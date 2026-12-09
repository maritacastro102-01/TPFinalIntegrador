import { useEffect, useState } from 'react'
import './index.css'

const API_URL = 'http://localhost:3000/api'

//guardan los productos agrupados, la variante elegida por producto (variantesSeleccionadas), 
// los ítems del carrito, el texto de busqueda, 
// si el panel lateral del carrito está abierto (mostrarCarrito), 
// el idCliente, los estados de carga/envío (cargando, comprando) 
// y los mensajes de éxito o error
function App() {
  const [productos, setProductos] = useState([])
  const [variantesSeleccionadas, setVariantesSeleccionadas] = useState({})
  const [carrito, setCarrito] = useState([])
  const [busqueda, setBusqueda] = useState('')
  const [mostrarCarrito, setMostrarCarrito] = useState(false)
  const [idCliente, setIdCliente] = useState('1')
  const [cargando, setCargando] = useState(true)
  const [comprando, setComprando] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState('')

  //cargarProductos:
  //hace un fetch a http://localhost:3000/api/productos. 
  // Como SQLite devuelve una fila por cada variante asociada al producto, 
  // el .reduce() agrupa las filas por idProducto para tener una sola tarjeta 
  // por producto con su arreglo variantes adentro.
  const cargarProductos = async () => {
    try {
      setError('')
      const res = await fetch(`${API_URL}/productos`)
      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || 'Error al obtener productos desde el servidor')
      }

      const agrupados = Object.values(
        (Array.isArray(data) ? data : []).reduce((acc, fila) => {
          const idProd = fila.idProducto
          if (!idProd) return acc

          if (!acc[idProd]) {
            acc[idProd] = {
              idProducto: idProd,
              nombre: fila.nombreProducto || 'Producto sin nombre',
              descripcion: fila.descripcion || '',
              imagen: fila.imagen || '',
              categoria: fila.tipo || 'Deportes',
              variantes: []
            }
          }

          if (fila.idVarianteProducto) {
            acc[idProd].variantes.push({
              idVarianteProducto: fila.idVarianteProducto,
              sku: fila.sku || '',
              color: fila.color || '',
              talle: fila.talle || '',
              precio: Number(fila.precio) || 0,
              stock: Number(fila.stock) || 0
            })
          }

          return acc
        }, {})
      )

      setProductos(agrupados)

      setVariantesSeleccionadas(prev => {
        const siguiente = { ...prev }
        for (const prod of agrupados) {
          if (!siguiente[prod.idProducto] && prod.variantes.length > 0) {
            siguiente[prod.idProducto] = prod.variantes[0].idVarianteProducto
          }
        }
        return siguiente
      })
    } catch (err) {
      setError(err.message || 'No se pudo conectar con http://localhost:3000')
    } finally {
      setCargando(false)
    }
  }

  useEffect(() => {
    cargarProductos()
  }, [])

  const obtenerVarianteActiva = (producto) => {
    if (!producto.variantes || producto.variantes.length === 0) return null
    const idSel = variantesSeleccionadas[producto.idProducto]
    return (
      producto.variantes.find(v => v.idVarianteProducto === idSel) ||
      producto.variantes[0]
    )
  }

  const seleccionarVariante = (idProducto, idVarianteProducto) => {
    setVariantesSeleccionadas(prev => ({
      ...prev,
      [idProducto]: Number(idVarianteProducto)
    }))
  }

  const agregar = (producto) => {
    setMensaje('')
    setError('')

    const variante = obtenerVarianteActiva(producto)
    if (!variante || variante.stock <= 0) {
      setError(`Sin stock disponible para ${producto.nombre}.`)
      return
    }

    const detalleVariante = [variante.color, variante.talle && `Talle ${variante.talle}`]
      .filter(Boolean)
      .join(' · ')

    setCarrito(actual => {
      const existente = actual.find(
        item => item.idVarianteProducto === variante.idVarianteProducto
      )

      if (existente) {
        if (existente.cantidad >= variante.stock) return actual
        return actual.map(item =>
          item.idVarianteProducto === variante.idVarianteProducto
            ? { ...item, cantidad: item.cantidad + 1, stock: variante.stock }
            : item
        )
      }

      return [
        ...actual,
        {
          idVarianteProducto: variante.idVarianteProducto,
          idProducto: producto.idProducto,
          nombre: producto.nombre,
          imagen: producto.imagen,
          detalleVariante,
          sku: variante.sku,
          precio: variante.precio,
          stock: variante.stock,
          cantidad: 1
        }
      ]
    })
  }

  const quitar = (idVarianteProducto) => {
    setCarrito(actual =>
      actual.filter(item => item.idVarianteProducto !== idVarianteProducto)
    )
  }

  const cambiarCantidad = (idVarianteProducto, cambio) => {
    setCarrito(actual =>
      actual.map(item => {
        if (item.idVarianteProducto !== idVarianteProducto) return item
        const nuevaCantidad = item.cantidad + cambio
        if (nuevaCantidad <= 0) return item
        return {
          ...item,
          cantidad: Math.min(item.stock, nuevaCantidad)
        }
      })
    )
  }

  const confirmarCompra = async () => {
    setMensaje('')
    setError('')

    const clienteNum = Number(idCliente)
    if (!Number.isInteger(clienteNum) || clienteNum <= 0) {
      setError('Ingresá un ID de cliente válido.')
      return
    }

    if (carrito.length === 0) return

    try {
      setComprando(true)
      const res = await fetch(`${API_URL}/compras`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idCliente: clienteNum,
          items: carrito.map(item => ({
            idVarianteProducto: item.idVarianteProducto,
            cantidad: item.cantidad
          }))
        })
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo completar la compra')
      }

      setMensaje(
        `¡Compra #${data.idVenta} confirmada! Total: ${Number(data.total).toLocaleString(
          'es-AR',
          { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }
        )}`
      )
      setCarrito([])
      await cargarProductos()
    } catch (err) {
      setError(err.message || 'Error al registrar la compra')
    } finally {
      setComprando(false)
    }
  }

  const total = carrito.reduce((suma, item) => suma + item.precio * item.cantidad, 0)
  const cantidadTotal = carrito.reduce((suma, item) => suma + item.cantidad, 0)

  const filtrados = productos.filter(p =>
    p.nombre.toLowerCase().includes(busqueda.toLowerCase()) ||
    p.categoria.toLowerCase().includes(busqueda.toLowerCase())
  )

  return (
    <>
      <header className="navbar">
        <a href="#inicio" className="logo">🏆 MUNDO<span> VIRTUAL</span></a>
        <nav>
          <a href="#inicio">Inicio</a>
          <a href="#catalogo">Productos</a>
          <a href="#nosotros">Nosotros</a>
          <a href="#contacto">Contacto</a>
        </nav>
        <button className="cart-button" onClick={() => setMostrarCarrito(true)}>
          🛒 Carrito ({cantidadTotal})
        </button>
      </header>

      <main>
        <section className="hero" id="inicio">
          <div className="hero-content">
            <p className="eyebrow">EQUIPÁ TU PASIÓN</p>
            <h1>EL DEPORTE<br />EMPIEZA ACÁ.</h1>
            <p>Todo lo que necesitás para entrenar, competir y superarte.</p>
            <a className="primary-button" href="#catalogo">EXPLORAR PRODUCTOS →</a>
          </div>
          <div className="hero-icon">🏃‍♂️</div>
        </section>

        <section className="benefits">
          <div>🚚 <span>Envíos a todo el país</span></div>
          <div>⭐ <span>Calidad garantizada</span></div>
          <div>💳 <span>Compra fácil y segura</span></div>
        </section>

        <section className="catalogo" id="catalogo">
          <p className="eyebrow">NUESTRO CATÁLOGO</p>
          <h2>Encontrá tu próximo desafío</h2>

          {error && <p style={{ color: '#b91c1c', fontWeight: 700 }}>{error}</p>}
          {mensaje && <p style={{ color: '#15803d', fontWeight: 700 }}>{mensaje}</p>}

          <input
            className="search"
            type="text"
            placeholder="Buscar productos o categorías..."
            value={busqueda}
            onChange={e => setBusqueda(e.target.value)}
          />

          {cargando ? (
            <p>Cargando productos desde la base de datos...</p>
          ) : (
            <div className="products-grid">
              {filtrados.map(producto => {
                const variante = obtenerVarianteActiva(producto)
                const precio = variante ? variante.precio : 0
                const stock = variante ? variante.stock : 0

                return (
                  <article className="product-card" key={producto.idProducto}>
                    <div className="product-image">
                      {producto.imagen ? (
                        <img src={producto.imagen} alt={producto.nombre} />
                      ) : (
                        <span>🏅</span>
                      )}
                    </div>

                    <div className="product-info">
                      <small>{producto.categoria}</small>
                      <h3>{producto.nombre}</h3>
                      <p>{producto.descripcion}</p>

                      {producto.variantes.length > 0 && (
                        <div style={{ margin: '8px 0' }}>
                          <label
                            htmlFor={`var-${producto.idProducto}`}
                            style={{ display: 'block', fontSize: '12px', color: '#64748b', marginBottom: '4px' }}
                          >
                            Variante:
                          </label>
                          <select
                            id={`var-${producto.idProducto}`}
                            value={variante.idVarianteProducto}
                            onChange={e => seleccionarVariante(producto.idProducto, e.target.value)}
                            style={{
                              width: '100%',
                              padding: '7px 8px',
                              borderRadius: '6px',
                              border: '1px solid #ccd4df',
                              background: '#fff',
                              fontSize: '13px'
                            }}
                          >
                            {producto.variantes.map(v => {
                              const etiqueta = [v.color, v.talle && `Talle ${v.talle}`]
                                .filter(Boolean)
                                .join(' · ')
                              return (
                                <option key={v.idVarianteProducto} value={v.idVarianteProducto}>
                                  {etiqueta || v.sku || `Variante #${v.idVarianteProducto}`}
                                </option>
                              )
                            })}
                          </select>
                        </div>
                      )}

                      <h3 className="price">
                        {precio.toLocaleString('es-AR', {
                          style: 'currency',
                          currency: 'ARS',
                          maximumFractionDigits: 0
                        })}
                      </h3>
                      <small>Stock: {stock} unidades</small>

                      <button
                        className="add-button"
                        disabled={!variante || stock <= 0}
                        onClick={() => agregar(producto)}
                      >
                        {stock > 0 ? '+ Agregar al carrito' : 'Sin stock'}
                      </button>
                    </div>
                  </article>
                )
              })}
              {filtrados.length === 0 && <p>No encontramos productos.</p>}
            </div>
          )}
        </section>

        <section className="about" id="nosotros">
          <h2>Más que una tienda, una pasión.</h2>
          <p>En Mundo Virtual creemos que cada objetivo comienza con las herramientas adecuadas. Encontrá todo para tu actividad deportiva.</p>
        </section>

        <section className="contact" id="contacto">
          <h2>¿Tenés alguna consulta?</h2>
          <p>Estamos para ayudarte a encontrar lo que necesitás.</p>
          <a href="mailto:mundovirtual@example.com">Contactanos por email</a>
        </section>
      </main>

      <footer>
        <strong>🏆 MUNDO VIRTUAL</strong>
        <p>Tu pasión, nuestro compromiso.</p>
        <small>© 2026 Mundo Virtual · Proyecto académico Full Stack</small>
      </footer>

      {mostrarCarrito && (
        <div className="cart-overlay" onClick={() => setMostrarCarrito(false)}>
          <section
            className="cart-section"
            onClick={e => e.stopPropagation()}
          >
            <button
              className="close-cart"
              onClick={() => setMostrarCarrito(false)}
            >
              ✕
            </button>

            <h2>🛒 Tu carrito</h2>

            <label style={{ display: 'block', marginBottom: '14px', fontSize: '14px' }}>
              ID Cliente:
              <input
                type="number"
                min="1"
                value={idCliente}
                onChange={e => setIdCliente(e.target.value)}
                style={{ marginLeft: '8px', width: '80px', padding: '6px' }}
              />
            </label>

            {error && <p style={{ color: '#b91c1c', fontWeight: 700, fontSize: '14px' }}>{error}</p>}
            {mensaje && <p style={{ color: '#15803d', fontWeight: 700, fontSize: '14px' }}>{mensaje}</p>}

            {carrito.length === 0 ? (
              <p>Tu carrito está vacío.</p>
            ) : (
              carrito.map(item => (
                <div className="cart-item" key={item.idVarianteProducto}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {item.imagen && (
                      <img
                        src={item.imagen}
                        alt={item.nombre}
                        style={{ width: '36px', height: '36px', objectFit: 'cover', borderRadius: '6px' }}
                      />
                    )}
                    <span>
                      <strong>{item.nombre}</strong>
                      {item.detalleVariante && (
                        <small style={{ display: 'block', color: '#64748b' }}>
                          {item.detalleVariante}
                        </small>
                      )}
                    </span>
                  </span>

                  <div className="cart-controls">
                    <button onClick={() => cambiarCantidad(item.idVarianteProducto, -1)}>−</button>
                    {item.cantidad}
                    <button onClick={() => cambiarCantidad(item.idVarianteProducto, 1)}>+</button>
                    <button onClick={() => quitar(item.idVarianteProducto)}>🗑️</button>
                  </div>

                  <strong>
                    {(item.precio * item.cantidad).toLocaleString('es-AR', {
                      style: 'currency',
                      currency: 'ARS',
                      maximumFractionDigits: 0
                    })}
                  </strong>
                </div>
              ))
            )}

            <h3>
              Total: {total.toLocaleString('es-AR', {
                style: 'currency',
                currency: 'ARS',
                maximumFractionDigits: 0
              })}
            </h3>

            <button
              className="add-button"
              disabled={!carrito.length || comprando}
              onClick={confirmarCompra}
            >
              {comprando ? 'Confirmando...' : 'Confirmar compra'}
            </button>
          </section>
        </div>
      )}
    </>
  )
}

export default App