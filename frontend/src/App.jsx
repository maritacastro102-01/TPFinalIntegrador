import { useEffect, useState } from 'react'
import './index.css'

const API_URL = 'http://localhost:3000/api'

function App() {
  const [productos, setProductos] = useState([])
  const [variantesSeleccionadas, setVariantesSeleccionadas] = useState({})
  const [carrito, setCarrito] = useState([])
  const [busqueda, setBusqueda] = useState('')
  const [mostrarCarrito, setMostrarCarrito] = useState(false)

  // Clientes traídos desde SQLite y cliente elegido en el paso de confirmación
  const [clientes, setClientes] = useState([])
  const [idCliente, setIdCliente] = useState('')
  const [pasoConfirmacion, setPasoConfirmacion] = useState(false)

  const [cargando, setCargando] = useState(true)
  const [comprando, setComprando] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState('')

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

  const cargarClientes = async () => {
    try {
      const res = await fetch(`${API_URL}/clientes`)
      const data = await res.json()
      if (res.ok && Array.isArray(data)) {
        setClientes(data)
        if (data.length > 0 && !idCliente) {
          setIdCliente(String(data[0].idCliente))
        }
      }
    } catch {
      // Si falla la carga de clientes, se mostrará aviso al intentar confirmar
    }
  }

  useEffect(() => {
    cargarProductos()
    cargarClientes()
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
    setPasoConfirmacion(false)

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

  // Paso 1 al tocar "Confirmar compra": abre selección de cliente + resumen + verificación
  const abrirConfirmacion = async () => {
    setMensaje('')
    setError('')
    if (carrito.length === 0) return

    if (clientes.length === 0) {
      await cargarClientes()
    }
    if (!idCliente && clientes.length > 0) {
      setIdCliente(String(clientes[0].idCliente))
    }
    setPasoConfirmacion(true)
  }

  // Paso 2: envía la compra al backend y asienta en `ventas` y `detalleVenta`
  const ejecutarCompraFinal = async () => {
    setMensaje('')
    setError('')

    const clienteNum = Number(idCliente)
    if (!Number.isInteger(clienteNum) || clienteNum <= 0) {
      setError('Seleccioná un cliente de la lista.')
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

      const clienteElegido = clientes.find(c => Number(c.idCliente) === clienteNum)
      const nombreCliente = clienteElegido
        ? `${clienteElegido.nombre} ${clienteElegido.apellido}`
        : `Cliente #${clienteNum}`

      setMensaje(
        `¡Compra #${data.idVenta} registrada en ventas para ${nombreCliente}! Total: ${Number(
          data.total
        ).toLocaleString('es-AR', {
          style: 'currency',
          currency: 'ARS',
          maximumFractionDigits: 0
        })}`
      )
      setCarrito([])
      setPasoConfirmacion(false)
      await cargarProductos()
    } catch (err) {
      setError(err.message || 'Error al registrar la compra')
    } finally {
      setComprando(false)
    }
  }

  const total = carrito.reduce((suma, item) => suma + item.precio * item.cantidad, 0)
  const cantidadTotal = carrito.reduce((suma, item) => suma + item.cantidad, 0)
  const clienteSeleccionado = clientes.find(c => String(c.idCliente) === String(idCliente))

  const filtrados = productos.filter(p =>
    p.nombre.toLowerCase().includes(busqueda.toLowerCase()) ||
    p.categoria.toLowerCase().includes(busqueda.toLowerCase())
  )

  const cerrarPanelCarrito = () => {
    setMostrarCarrito(false)
    setPasoConfirmacion(false)
  }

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

       {/*  <section className="about" id="nosotros">
          <h2>Más que una tienda, una pasión.</h2>
          <p>En Mundo Virtual creemos que cada objetivo comienza con las herramientas adecuadas. Encontrá todo para tu actividad deportiva.</p>
        </section> */}
        <section className="about" id="nosotros">
          <p className="eyebrow">CONOCENOS</p>
          <h2>Más que una tienda, una pasión.</h2>
          <p className="about-intro">
            En Mundo Virtual creemos que cada objetivo comienza con las herramientas adecuadas.
            Acompañamos a deportistas amateur y profesionales con equipamiento confiable y atención cercana.
          </p>

          <div className="about-grid">
            <article className="about-card">
              <h3>📖 Nuestra Historia</h3>
              <p>
                Nacimos en 2018 como un pequeño emprendimiento barrial impulsado por amantes del running
                y el entrenamiento funcional. Con el tiempo crecimos gracias a la confianza de nuestra
                comunidad y sumamos venta online para llegar a deportistas de todo el país.
              </p>
            </article>

            <article className="about-card">
              <h3>🎯 Nuestra Misión</h3>
              <p>
                Brindar indumentaria, calzado y accesorios deportivos de primera calidad a precios
                accesibles, asesorando a cada cliente para que encuentre exactamente lo que necesita
                según su disciplina y nivel.
              </p>
            </article>

            <article className="about-card">
              <h3>🚀 Nuestras Metas</h3>
              <ul>
                <li>Ampliar nuestro catálogo con líneas sustentables y tecnología deportiva.</li>
                <li>Garantizar entregas rápidas en todo el territorio nacional.</li>
                <li>Fomentar el deporte comunitario apoyando carreras y clubes locales.</li>
              </ul>
            </article>

            <article className="about-card about-card--full">
              <h3>📍 Nuestras Sucursales</h3>
              <ul>
                <li><strong>Casa Central – CABA:</strong> Av. Corrientes 2450, Balvanera (Lun a Sáb de 9 a 20 hs).</li>
                <li><strong>Sucursal Zona Norte:</strong> Av. Santa Fe 1420, Martínez (Lun a Sáb de 10 a 20 hs).</li>
                <li><strong>Sucursal Córdoba Capital:</strong> Av. Colón 780, Centro (Lun a Sáb de 9:30 a 19:30 hs).</li>
              </ul>
            </article>
          </div>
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
        <div className="cart-overlay" onClick={cerrarPanelCarrito}>
          <section
            className="cart-section"
            onClick={e => e.stopPropagation()}
          >
            <button
              className="close-cart"
              onClick={cerrarPanelCarrito}
            >
              ✕
            </button>

            <h2>🛒 Tu carrito</h2>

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

            {!pasoConfirmacion ? (
              <button
                className="add-button"
                disabled={!carrito.length || comprando}
                onClick={abrirConfirmacion}
              >
                Confirmar compra
              </button>
            ) : (
              <div
                style={{
                  marginTop: '14px',
                  padding: '14px',
                  borderRadius: '10px',
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1'
                }}
              >
                <h4 style={{ margin: '0 0 10px 0' }}>Verificar cliente y compra</h4>

                <label style={{ display: 'block', marginBottom: '12px', fontSize: '14px', fontWeight: 600 }}>
                  Seleccioná el cliente:
                  <select
                    value={idCliente}
                    onChange={e => setIdCliente(e.target.value)}
                    style={{
                      display: 'block',
                      width: '100%',
                      marginTop: '6px',
                      padding: '8px',
                      borderRadius: '6px',
                      border: '1px solid #94a3b8',
                      background: '#fff'
                    }}
                  >
                    {clientes.map(c => (
                      <option key={c.idCliente} value={c.idCliente}>
                        #{c.idCliente} — {c.nombre} {c.apellido} {c.dni ? `(DNI ${c.dni})` : ''}
                      </option>
                    ))}
                  </select>
                </label>

                <div style={{ fontSize: '13px', marginBottom: '12px', color: '#334155' }}>
                  <strong>Detalle de lo que va a comprar:</strong>
                  <ul style={{ margin: '6px 0 0 18px', padding: 0 }}>
                    {carrito.map(item => (
                      <li key={item.idVarianteProducto}>
                        {item.cantidad} × {item.nombre}
                        {item.detalleVariante ? ` (${item.detalleVariante})` : ''} —{' '}
                        <strong>
                          {(item.precio * item.cantidad).toLocaleString('es-AR', {
                            style: 'currency',
                            currency: 'ARS',
                            maximumFractionDigits: 0
                          })}
                        </strong>
                      </li>
                    ))}
                  </ul>
                </div>

                <p style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>
                  ¿Está segura esta persona (
                  {clienteSeleccionado
                    ? `${clienteSeleccionado.nombre} ${clienteSeleccionado.apellido}`
                    : `Cliente #${idCliente}`}
                  ) de realizar esta compra por{' '}
                  {total.toLocaleString('es-AR', {
                    style: 'currency',
                    currency: 'ARS',
                    maximumFractionDigits: 0
                  })}
                  ?
                </p>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    className="add-button"
                    disabled={comprando}
                    onClick={ejecutarCompraFinal}
                  >
                    {comprando ? 'Asentando venta...' : 'Sí, confirmar y registrar venta'}
                  </button>
                  <button
                    type="button"
                    disabled={comprando}
                    onClick={() => setPasoConfirmacion(false)}
                    style={{
                      padding: '10px 14px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      background: '#fff',
                      cursor: 'pointer'
                    }}
                  >
                    Volver
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  )
}

export default App