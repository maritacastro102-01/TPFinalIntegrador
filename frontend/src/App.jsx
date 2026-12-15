import { useEffect, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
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

  // Diapositivas del carrusel de la pagina de inicio
  const slidesHero = [
    {
      imagen: 'https://images.unsplash.com/photo-1552674605-db6ffd4facb5?auto=format&fit=crop&w=1000&q=80',
      titulo: 'Running & Atletismo',
      subtitulo: 'Calzado liviano y máxima amortiguación para cada kilómetro'
    },
    {
      imagen: 'https://images.unsplash.com/photo-1579952363873-27f3bade9f55?auto=format&fit=crop&w=1000&q=80',
      titulo: 'Fútbol & Equipo',
      subtitulo: 'Pelotas oficiales, botines e indumentaria técnica'
    },
    {
      imagen: 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=1000&q=80',
      titulo: 'Fitness & Entrenamiento',
      subtitulo: 'Equipamiento de fuerza, funcional y accesorios'
    },
    {
      imagen: 'https://images.unsplash.com/photo-1517649763962-0c623066013b?auto=format&fit=crop&w=1000&q=80',
      titulo: 'Ciclismo & Outdoor',
      subtitulo: 'Rendimiento y resistencia al aire libre'
    }
  ]

  const [slideActual, setSlideActual] = useState(0)
  const [pausarCarrusel, setPausarCarrusel] = useState(false)

  const navigate = useNavigate()
  const location = useLocation()

  // Avance automático del carrusel (se pausa al pasar el cursor, enfocar con teclado o tocar Pausar)
  useEffect(() => {
    if (pausarCarrusel) return
    const intervalo = setInterval(() => {
      setSlideActual(prev => (prev + 1) % slidesHero.length)
    }, 5000)
    return () => clearInterval(intervalo)
  }, [slidesHero.length, pausarCarrusel])

  // Si alguien navega a /#catalogo, lo llevamos a /productos
  useEffect(() => {
    if (location.pathname === '/' && location.hash === '#catalogo') {
      navigate('/productos', { replace: true })
    }
  }, [location.pathname, location.hash, navigate])

  // Sube arriba al cambiar de ruta
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [location.pathname])

  const irASeccion = (e, seccionId) => {
    e.preventDefault()
    if (seccionId === 'contacto') {
      const el = document.getElementById('contacto')
      if (el) el.scrollIntoView({ behavior: 'smooth' })
      return
    }

    if (location.pathname !== '/') {
      navigate('/')
      setTimeout(() => {
        const el = document.getElementById(seccionId)
        if (el) el.scrollIntoView({ behavior: 'smooth' })
      }, 80)
    } else {
      const el = document.getElementById(seccionId)
      if (el) el.scrollIntoView({ behavior: 'smooth' })
    }
  }

  const cargarProductos = async () => {
    try {
      setError('')
      const res = await fetch(`${API_URL}/productos`)
      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || 'Error al obtener productos desde el servidor')
      }

      // para que queden agrupados en un mismo cuadro las variantes de colores y talles
      // porque sino se duplicaban o triplicaban los productos segun sus variantes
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

  // carga los clientes para cuando confirma la compra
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

  // va a la tabla a obtener las diferentes variantes
  const obtenerVarianteActiva = (producto) => {
    if (!producto.variantes || producto.variantes.length === 0) return null
    const idSel = variantesSeleccionadas[producto.idProducto]
    return (
      producto.variantes.find(v => v.idVarianteProducto === idSel) ||
      producto.variantes[0]
    )
  }

  // selecciona las variantes
  const seleccionarVariante = (idProducto, idVarianteProducto) => {
    setVariantesSeleccionadas(prev => ({
      ...prev,
      [idProducto]: Number(idVarianteProducto)
    }))
  }

  // agregar producto al carro
  const agregar = (producto) => {
    setMensaje('')
    setError('')
    setPasoConfirmacion(false)

    // si no hay stock avisa
    const variante = obtenerVarianteActiva(producto)
    if (!variante || variante.stock <= 0) {
      setError(`Sin stock disponible para ${producto.nombre}.`)
      return
    }

    // muestra el detalle segun la variante del producto
    const detalleVariante = [variante.color, variante.talle && `Talle ${variante.talle}`]
      .filter(Boolean)
      .join(' · ')

    // en el carro se van sumando los productos con variantes y cuando hay una
    // variante repetida suma 1 al existente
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

  // elimina la variante del producto
  const quitar = (idVarianteProducto) => {
    setCarrito(actual =>
      actual.filter(item => item.idVarianteProducto !== idVarianteProducto)
    )
  }

  // va cambiando las cantidades de los productos segun agregue o
  // saque variantes de productos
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

  // Paso 1 al tocar Confirmar compra: abre selección de cliente + resumen + verificación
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

  // Paso 2: envía la compra al backend y asienta en ventas y detalleVenta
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

  // busqueda de productos en la pagina
  const filtrados = productos.filter(p =>
    p.nombre.toLowerCase().includes(busqueda.toLowerCase()) ||
    p.categoria.toLowerCase().includes(busqueda.toLowerCase())
  )

  // cerrar el panel lateral del carro
  const cerrarPanelCarrito = () => {
    setMostrarCarrito(false)
    setPasoConfirmacion(false)
  }

  const renderBeneficios = () => (
    <section className="benefits" aria-label="Beneficios de la tienda">
      <div>🚚 <span>Envíos a todo el país</span></div>
      <div>⭐ <span>Calidad garantizada</span></div>
      <div>💳 <span>Compra fácil y segura</span></div>
    </section>
  )

  const renderCatalogo = () => (
    <section className="catalogo" id="catalogo">
      <p className="eyebrow">NUESTRO CATÁLOGO</p>
      <h2>Encontrá tu próximo desafío</h2>

      {error && <p style={{ color: '#b91c1c', fontWeight: 700 }}>{error}</p>}
      {mensaje && <p style={{ color: '#15803d', fontWeight: 700 }}>{mensaje}</p>}

      <label htmlFor="buscador-productos" className="sr-only">
        Buscar productos o categorías
      </label>
      <input
        id="buscador-productos"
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
                    <span aria-hidden="true">🏅</span>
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
                    type="button"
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
  )

  // *********cabecera y diseño general de la pagina
  return (
    <>
      <header className="navbar">
        <Link to="/" className="logo">
          <img
            src="/imagenes/logoMundoVirtual.png"
            //alt="Mundo Virtual"
            className="logo-img"
          />
          <span>MUNDO<span> VIRTUAL</span></span>
        </Link>
        <nav aria-label="Navegación principal">
          <Link to="/" className={location.pathname === '/' ? 'active-link' : ''}>Inicio</Link>
          <Link to="/productos" className={location.pathname === '/productos' ? 'active-link' : ''}>Productos</Link>
          <Link to="/nosotros" className={location.pathname === '/nosotros' ? 'active-link' : ''}>Nosotros</Link>
          <a href="#contacto" onClick={e => irASeccion(e, 'contacto')}>Contacto</a>
        </nav>
        <button
          type="button"
          className="cart-button"
          aria-label={`Abrir carrito, ${cantidadTotal} productos`}
          onClick={() => setMostrarCarrito(true)}
        >
          🛒 Carrito ({cantidadTotal})
        </button>
      </header>

      <main>
        <Routes>
          {/* INICIO: Leyenda a la izquierda + Carrusel a la derecha (sin ícono del corredor) + Beneficios */}
          <Route
            path="/"
            element={
              <>
                <section className="hero" id="inicio" aria-labelledby="hero-titulo">
                  <div className="hero-content">
                    <span className="eyebrow-pill">⚡ NUEVA TEMPORADA 2027 · EQUIPÁ TU PASIÓN</span>
                    <h1 id="hero-titulo">
                      EL DEPORTE<br />
                      <span className="hero-highlight">EMPIEZA ACÁ.</span>
                    </h1>
                    <p className="hero-subtitle">
                      Potenciá cada entrenamiento con indumentaria técnica, calzado de alto
                      rendimiento y accesorios pensados para superar tus propios límites.
                    </p>

                    <div className="hero-actions">
                      <Link className="primary-button" to="/productos">EXPLORAR PRODUCTOS →</Link>
                      <Link className="secondary-button" to="/nosotros">Conocenos</Link>
                    </div>

                    <div className="hero-tags" aria-label="Disciplinas destacadas">
                      <span>🏃 Running</span>
                      <span>⚽ Fútbol</span>
                      <span>🏋️ Fitness</span>
                      <span>🚴 Ciclismo</span>
                    </div>
                  </div>

                  <div
                    className="hero-carousel"
                    role="region"
                    aria-roledescription="carrusel"
                    aria-label="Galería de disciplinas deportivas"
                    onMouseEnter={() => setPausarCarrusel(true)}
                    onMouseLeave={() => setPausarCarrusel(false)}
                    onFocus={() => setPausarCarrusel(true)}
                    onBlur={() => setPausarCarrusel(false)}
                  >
                    <img
                      src={slidesHero[slideActual].imagen}
                      alt={`${slidesHero[slideActual].titulo}: ${slidesHero[slideActual].subtitulo}`}
                      className="hero-image"
                    />

                    <button
                      type="button"
                      className="carousel-arrow carousel-arrow--prev"
                      aria-label="Imagen anterior"
                      onClick={() =>
                        setSlideActual(prev => (prev - 1 + slidesHero.length) % slidesHero.length)
                      }
                    >
                      ‹
                    </button>

                    <button
                      type="button"
                      className="carousel-arrow carousel-arrow--next"
                      aria-label="Imagen siguiente"
                      onClick={() => setSlideActual(prev => (prev + 1) % slidesHero.length)}
                    >
                      ›
                    </button>

                    <button
                      type="button"
                      className="carousel-pause"
                      aria-pressed={pausarCarrusel}
                      aria-label={pausarCarrusel ? 'Reanudar carrusel' : 'Pausar carrusel'}
                      onClick={() => setPausarCarrusel(prev => !prev)}
                    >
                      {pausarCarrusel ? '▶' : '❚❚'}
                    </button>

                    <div className="hero-badge" aria-live="polite">
                      <strong>{slidesHero[slideActual].titulo}</strong>
                      <span>{slidesHero[slideActual].subtitulo}</span>
                    </div>

                    <div className="carousel-dots" role="group" aria-label="Seleccionar diapositiva">
                      {slidesHero.map((slide, idx) => (
                        <button
                          key={slide.titulo}
                          type="button"
                          aria-label={`Diapositiva ${idx + 1}: ${slide.titulo}`}
                          aria-current={idx === slideActual ? 'true' : 'false'}
                          className={`carousel-dot ${idx === slideActual ? 'active' : ''}`}
                          onClick={() => setSlideActual(idx)}
                        />
                      ))}
                    </div>
                  </div>
                </section>

                {renderBeneficios()}
              </>
            }
          />

          {/* PRODUCTOS: Beneficios + Catálogo */}
          <Route
            path="/productos"
            element={
              <>
                {renderBeneficios()}
                {renderCatalogo()}
              </>
            }
          />

          {/* NOSOTROS: Historia, Misión, Metas y Sucursales */}
          <Route
            path="/nosotros"
            element={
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
            }
          />

          <Route path="/catalogo" element={<Navigate to="/productos" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>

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
            aria-label="Carrito de compras"
            onClick={e => e.stopPropagation()}
          >
            <button
              type="button"
              className="close-cart"
              aria-label="Cerrar carrito"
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
                    <button
                      type="button"
                      aria-label={`Restar una unidad de ${item.nombre}`}
                      onClick={() => cambiarCantidad(item.idVarianteProducto, -1)}
                    >
                      −
                    </button>
                    {item.cantidad}
                    <button
                      type="button"
                      aria-label={`Sumar una unidad de ${item.nombre}`}
                      onClick={() => cambiarCantidad(item.idVarianteProducto, 1)}
                    >
                      +
                    </button>
                    <button
                      type="button"
                      aria-label={`Quitar ${item.nombre} del carrito`}
                      onClick={() => quitar(item.idVarianteProducto)}
                    >
                      🗑️
                    </button>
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
                type="button"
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
                    type="button"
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