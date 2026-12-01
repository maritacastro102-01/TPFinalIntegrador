const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const path = require('path');

const app = express();

// 1. Puertos y CORS
const PORT = process.env.PORT || 3000;       // Puerto donde corre este servidor backend
const FRONTEND_URL = 'http://localhost:5173'; // Puerto donde corre el frontend (Vite + React)

app.use(cors({
  origin: FRONTEND_URL
}));
app.use(express.json());

// 2. Conexión a la base de datos SQLite local
const dbPath = path.join(__dirname, 'baseDeDatos', 'TiendaDeportes.db');
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error al conectar con SQLite:', err.message);
  } else {
    console.log('Conectado a TiendaDeportes.db en:', dbPath);
    db.run('PRAGMA foreign_keys = ON');
  }
});

// 3. Funciones helper con Promises para usar async/await con sqlite3 
//envuelve db.all: Sirve cuando esperás varias filas (por ejemplo, 
//todos los productos o el detalle de una venta). Devuelve un array rows.
function queryAll(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}
//queryGet -> envuelve db.get: Sirve cuando esperás una sola fila (por ejemplo, 
// buscar un cliente o consultar el stock de una variante).
//  Devuelve un objeto row (o undefined si no existe).
function queryGet(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

//runQuery -> envuelve db.run: Sirve cuando modificás o 
// insertás datos (INSERT, UPDATE, DELETE, BEGIN TRANSACTION, COMMIT, ROLLBACK). 
// Devuelve { lastID, changes }, donde lastID es el ID nuevo que se generó 
// (por ejemplo el idVenta recién creado).
function runQuery(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

// 4. Rutas de Productos
// GET /api/productos -> Obtiene todos los productos con variantes y stock
app.get('/api/productos', async (req, res) => {
  try {
    const sql = `
      SELECT
        p.idProducto,
        p.nombreProducto,
        p.descripcion,
        p.idTipo,
        t.descripcion AS tipo,
        vp.idVarianteProducto,
        vp.sku,
        vp.color,
        vp.talle,
        vp.precio,
        COALESCE(s.cantidad, 0) AS stock
      FROM producto p
      LEFT JOIN tipo t ON p.idTipo = t.idTipo
      LEFT JOIN varianteProducto vp ON p.idProducto = vp.idProducto
      LEFT JOIN stock s ON vp.idVarianteProducto = s.idVarianteProducto
    `;
    const productos = await queryAll(sql);
    res.json(productos);
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener productos', detalle: error.message });
  }
});

// GET /api/productos/:id -> Obtiene un producto específico y sus variantes
app.get('/api/productos/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID de producto inválido' });
    }

    const sql = `
      SELECT
        p.idProducto,
        p.nombreProducto,
        p.descripcion,
        p.idTipo,
        t.descripcion AS tipo,
        vp.idVarianteProducto,
        vp.sku,
        vp.color,
        vp.talle,
        vp.precio,
        COALESCE(s.cantidad, 0) AS stock
      FROM producto p
      LEFT JOIN tipo t ON p.idTipo = t.idTipo
      LEFT JOIN varianteProducto vp ON p.idProducto = vp.idProducto
      LEFT JOIN stock s ON vp.idVarianteProducto = s.idVarianteProducto
      WHERE p.idProducto = ?
    `;
    const filas = await queryAll(sql, [id]);
    if (filas.length === 0) {
      return res.status(404).json({ error: 'Producto no encontrado' });
    }
    res.json(filas);
  } catch (error) {
    res.status(500).json({ error: 'Error al consultar el producto', detalle: error.message });
  }
});

// 5. Rutas de Compras / Ventas
// POST /api/compras -> Registra en `ventas` y `detalleVenta` y descuenta `stock`
app.post('/api/compras', async (req, res) => {
  const { idCliente, idSesionCarrito, items } = req.body;

  const clienteId = Number(idCliente);
  if (!Number.isInteger(clienteId) || clienteId <= 0) {
    return res.status(400).json({ error: 'Debe indicar un idCliente válido' });
  }

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'El carrito está vacío o el formato es inválido' });
  }

  try {
    await runQuery('BEGIN TRANSACTION');

    const cliente = await queryGet('SELECT idCliente FROM cliente WHERE idCliente = ?', [clienteId]);
    if (!cliente) {
      throw new Error(`El cliente con idCliente ${clienteId} no existe`);
    }

    const sesionId = idSesionCarrito ? Number(idSesionCarrito) : null;
    if (sesionId !== null) {
      if (!Number.isInteger(sesionId) || sesionId <= 0) {
        throw new Error('idSesionCarrito inválido');
      }
      const sesion = await queryGet(
        'SELECT idSesionCarrito FROM sesionCarrito WHERE idSesionCarrito = ?',
        [sesionId]
      );
      if (!sesion) {
        throw new Error(`La sesión de carrito ${sesionId} no existe`);
      }
    }

    let totalVenta = 0;
    const detallesPreparados = [];

    for (const item of items) {
      const idVariante = Number(item.idVarianteProducto);
      const cantidad = Number(item.cantidad);

      if (!Number.isInteger(idVariante) || idVariante <= 0 || !Number.isInteger(cantidad) || cantidad <= 0) {
        throw new Error('Cada ítem debe incluir idVarianteProducto y cantidad entera mayor a 0');
      }

      const variante = await queryGet(
        `SELECT
          vp.idVarianteProducto,
          vp.idProducto,
          vp.precio,
          p.nombreProducto,
          COALESCE(s.cantidad, 0) AS stockActual
         FROM varianteProducto vp
         JOIN producto p ON vp.idProducto = p.idProducto
         LEFT JOIN stock s ON vp.idVarianteProducto = s.idVarianteProducto
         WHERE vp.idVarianteProducto = ?`,
        [idVariante]
      );

      if (!variante) {
        throw new Error(`La variante de producto ${idVariante} no existe`);
      }

      if (variante.stockActual < cantidad) {
        throw new Error(
          `Stock insuficiente para "${variante.nombreProducto}" (variante ${idVariante}). Disponible: ${variante.stockActual}`
        );
      }

      const precioUnitario = Number(variante.precio);
      const subtotal = Number((precioUnitario * cantidad).toFixed(2));
      totalVenta = Number((totalVenta + subtotal).toFixed(2));

      detallesPreparados.push({
        idProducto: variante.idProducto,
        idVarianteProducto: variante.idVarianteProducto,
        cantidad,
        precioUnitario,
        subtotal
      });
    }

    const ventaResult = await runQuery(
      `INSERT INTO ventas (idCliente, idSesionCarrito, total, estado)
       VALUES (?, ?, ?, 'confirmada')`,
      [clienteId, sesionId, totalVenta]
    );
    const idVenta = ventaResult.lastID;

    for (const det of detallesPreparados) {
      await runQuery(
        `INSERT INTO detalleVenta (idVenta, idProducto, idVarianteProducto, cantidad, precioUnitario, subtotal)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [idVenta, det.idProducto, det.idVarianteProducto, det.cantidad, det.precioUnitario, det.subtotal]
      );

      await runQuery(
        `UPDATE stock
         SET cantidad = cantidad - ?,
             fechaActualizacion = datetime('now', 'localtime')
         WHERE idVarianteProducto = ?`,
        [det.cantidad, det.idVarianteProducto]
      );
    }

    if (sesionId !== null) {
      await runQuery(
        `UPDATE sesionCarrito
         SET estado = 'convertido',
             fechaActual = datetime('now', 'localtime')
         WHERE idSesionCarrito = ?`,
        [sesionId]
      );
    }

    await runQuery('COMMIT');

    res.status(201).json({
      mensaje: 'Venta registrada con éxito',
      idVenta,
      idCliente: clienteId,
      total: totalVenta,
      items: detallesPreparados
    });
  } catch (error) {
    try {
      await runQuery('ROLLBACK');
    } catch (rollbackErr) {
      console.error('Error en ROLLBACK:', rollbackErr.message);
    }
    res.status(400).json({ error: error.message });
  }
});

// GET /api/compras -> Consulta todas las ventas
app.get('/api/compras', async (req, res) => {
  try {
    const ventas = await queryAll('SELECT * FROM ventas ORDER BY idVenta DESC');
    res.json(ventas);
  } catch (error) {
    res.status(500).json({ error: 'Error al consultar ventas', detalle: error.message });
  }
});

// GET /api/compras/:id -> Consulta una venta y su detalle
app.get('/api/compras/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID de venta inválido' });
    }

    const venta = await queryGet('SELECT * FROM ventas WHERE idVenta = ?', [id]);
    if (!venta) {
      return res.status(404).json({ error: 'Venta no encontrada' });
    }

    const detalle = await queryAll(
      `SELECT
        dv.*,
        p.nombreProducto,
        vp.sku,
        vp.color,
        vp.talle
       FROM detalleVenta dv
       JOIN producto p ON dv.idProducto = p.idProducto
       LEFT JOIN varianteProducto vp ON dv.idVarianteProducto = vp.idVarianteProducto
       WHERE dv.idVenta = ?`,
      [id]
    );

    res.json({ ...venta, detalle });
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener el detalle de la venta', detalle: error.message });
  }
});

// 6. Arranque del servidor
app.listen(PORT, () => {
  console.log(`Backend corriendo en http://localhost:${PORT}`);
  console.log(`Esperando peticiones del frontend en ${FRONTEND_URL}`);
});