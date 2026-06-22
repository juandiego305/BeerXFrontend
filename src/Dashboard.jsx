import { useEffect, useMemo, useState } from 'react';
import { 
  Beer, LayoutDashboard, Package, ShoppingCart, 
  LogOut, Box, AlertTriangle, ArrowDownUp, TrendingUp, Clock, Store, BarChart3, CalendarDays, CalendarRange, CalendarClock, Truck,Users
} from 'lucide-react';
import Productos from './Productos';
import Entradas from './Entradas';
import Ventas from './Ventas';
import Informes from './Informes';
import Usuarios from './Usuarios';

const formatCurrency = (value) => {
  const numericValue = Number(value);

  if (!Number.isFinite(numericValue)) {
    return 'N/D';
  }

  return `$${numericValue.toLocaleString('es-CO')}`;
};

const getMovementDate = (movement) => {
  const rawDate = movement.fecha || movement.created_at || movement.createdAt || movement.date || movement.timestamp || movement.fecha_creacion;
  if (!rawDate) return null;

  const parsedDate = new Date(rawDate);
  return Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
};

const getMovementQuantity = (movement) => {
  const quantity = Number(movement.cantidad ?? movement.cantidad_vendida ?? movement.amount ?? 0);
  return Number.isFinite(quantity) ? quantity : 0;
};

const getMovementProductReference = (movement) => {
  return movement.producto || movement.product || movement.producto_detalle || movement.producto_info || null;
};

const getMovementProductId = (movement) => {
  const productReference = getMovementProductReference(movement);

  return productReference?.id
    ?? movement.producto_id
    ?? movement.product_id
    ?? movement.product
    ?? movement.producto;
};

const getMovementUnitPrice = (movement, productsById = new Map()) => {
  const productReference = getMovementProductReference(movement);
  const productId = getMovementProductId(movement);
  const productFromCatalog = productsById.get(String(productId));
  const price = movement.precio_unitario
    ?? movement.unit_price
    ?? movement.precio
    ?? productReference?.precio_unitario
    ?? productReference?.precio
    ?? productFromCatalog?.precio_unitario
    ?? productFromCatalog?.precio
    ?? productFromCatalog?.price;
  const numericPrice = Number(price);
  return Number.isFinite(numericPrice) ? numericPrice : null;
};

const getMovementSalesTotal = (movement, productsById = new Map()) => {
  const unitPrice = getMovementUnitPrice(movement, productsById);
  const quantity = getMovementQuantity(movement);

  if (unitPrice === null) {
    return null;
  }

  return unitPrice * quantity;
};

const getMovementUser = (movement) => {
  return movement.usuario?.username
    || movement.usuario?.nombre
    || movement.user?.username
    || movement.user?.name
    || movement.usuario_nombre
    || movement.username
    || 'Sistema';
};

const getMovementTypeLabel = (movement) => {
  const type = (movement.tipo_movimiento || movement.tipo || '').toString().toUpperCase();

  if (type === 'SALIDA') return 'Venta';
  if (type === 'ENTRADA') return 'Entrada';
  return type || 'Movimiento';
};

const normalizeMovement = (movement, productsById = new Map()) => {
  const date = getMovementDate(movement);
  const quantity = getMovementQuantity(movement);
  const salesTotal = getMovementSalesTotal(movement, productsById);
  const productReference = getMovementProductReference(movement);
  const productFromCatalog = productsById.get(String(getMovementProductId(movement)));
  const productName = productReference?.nombre
    || productReference?.name
    || movement.producto_nombre
    || movement.nombre_producto
    || productFromCatalog?.nombre
    || productFromCatalog?.name
    || movement.nombre
    || `Movimiento #${movement.id}`;

  return {
    id: movement.id,
    producto: productName,
    fecha: date,
    fechaTexto: date ? date.toLocaleDateString('es-CO') : 'Sin fecha',
    mesTexto: date ? date.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' }) : 'Sin fecha',
    anioTexto: date ? date.getFullYear().toString() : 'Sin fecha',
    cantidad: quantity,
    total: salesTotal,
    totalTexto: salesTotal === null ? 'N/D' : formatCurrency(salesTotal),
    tipo: movement.tipo_movimiento || movement.tipo || 'SALIDA',
    tipoLabel: getMovementTypeLabel(movement),
    usuario: getMovementUser(movement),
  };
};

const getProductStock = (product, stockByProductId = new Map()) => {
  const stock = product.stock_actual ?? product.stock ?? product.existencias ?? product.cantidad_stock ?? product.cantidad ?? product.unidades ?? product.inventario;
  const numericStock = Number(stock);
  if (Number.isFinite(numericStock)) {
    return numericStock;
  }

  const fallbackStock = Number(stockByProductId.get(String(product.id)));
  return Number.isFinite(fallbackStock) ? fallbackStock : null;
};

const getProductMinStock = (product) => {
  const minimum = product.stock_minimo ?? product.min_stock ?? product.stock_min ?? product.minimo ?? product.stock_bajo ?? product.stockMinimo;
  const numericMinimum = Number(minimum);
  return Number.isFinite(numericMinimum) ? numericMinimum : null;
};

const getProductName = (product) => product.nombre || product.name || `Producto #${product.id}`;

const getProductPrice = (product) => {
  const price = product.precio_unitario ?? product.precio ?? product.price;
  const numericPrice = Number(price);
  return Number.isFinite(numericPrice) ? numericPrice : null;
};

const getProductCategory = (product) => product.categoria || product.category || product.tipo || 'General';

const getStockLevelClass = (stock) => {
  if (!Number.isFinite(stock) || stock <= 0) return 'stock-level-low';
  if (stock <= 10) return 'stock-level-medium';
  return 'stock-level-high';
};

const groupMovements = (movements, keySelector) => {
  const groups = new Map();

  movements.forEach((movement) => {
    const { key, label, sortValue } = keySelector(movement);
    const current = groups.get(key) || { key, label, sortValue, registros: 0, unidades: 0, total: 0, totalConocido: true };

    current.registros += 1;
    current.unidades += movement.cantidad;

    if (movement.total === null) {
      current.totalConocido = false;
    } else if (current.totalConocido) {
      current.total += movement.total;
    }

    groups.set(key, current);
  });

  return [...groups.values()].sort((a, b) => {
    if (a.sortValue === null) return 1;
    if (b.sortValue === null) return -1;
    return b.sortValue - a.sortValue;
  });
};

export default function Dashboard({ onLogout }) {
  const [seccionActual, setSeccionActual] = useState('resumen');
  const [productos, setProductos] = useState([]);
  const [movimientos, setMovimientos] = useState([]);
  const [stockCalculadoPorProducto, setStockCalculadoPorProducto] = useState(() => new Map());
  const [cargandoDashboard, setCargandoDashboard] = useState(true);
  const [errorDashboard, setErrorDashboard] = useState('');
  const [informes, setInformes] = useState([]);
  const [cargandoInformes, setCargandoInformes] = useState(false);
  const [errorInformes, setErrorInformes] = useState('');
  const rol = localStorage.getItem('rol') || '1'; 
  const esAdmin = rol === '1';

  const productosPorId = useMemo(() => {
    return new Map(
      productos.map((producto) => [String(producto.id), producto])
    );
  }, [productos]);

  const cargarProductosYMovimientos = async () => {
    setCargandoDashboard(true);
    setErrorDashboard('');

    try {
      const token = localStorage.getItem('access_token');
      const [productosResponse, movimientosResponse] = await Promise.allSettled([
        fetch('https://beerx.onrender.com/inventario/api/productos/', {
          cache: 'no-store',
          headers: { 'Authorization': `Bearer ${token}` }
        }),
        fetch('https://beerx.onrender.com/inventario/api/movimientos/', {
          cache: 'no-store',
          headers: { 'Authorization': `Bearer ${token}` }
        })
      ]);

      let productosNormalizados = [];
      let movimientosNormalizados = [];

      if (productosResponse.status === 'fulfilled' && productosResponse.value.ok) {
        const productosData = await productosResponse.value.json();
        productosNormalizados = Array.isArray(productosData) ? productosData : (productosData.results || []);
      }

      if (movimientosResponse.status === 'fulfilled' && movimientosResponse.value.ok) {
        const movimientosData = await movimientosResponse.value.json();
        movimientosNormalizados = Array.isArray(movimientosData) ? movimientosData : (movimientosData.results || []);
      }

      const productosIndex = new Map(productosNormalizados.map((producto) => [String(producto.id), producto]));
      const stockMap = new Map();

      movimientosNormalizados.forEach((movimiento) => {
        const productoId = getMovementProductId(movimiento);
        if (productoId === null || productoId === undefined) return;

        const key = String(productoId);
        const cantidad = getMovementQuantity(movimiento);
        const tipo = (movimiento.tipo_movimiento || movimiento.tipo || '').toString().toUpperCase();
        const actual = stockMap.get(key) || 0;

        if (tipo === 'ENTRADA') {
          stockMap.set(key, actual + cantidad);
        } else if (tipo === 'SALIDA') {
          stockMap.set(key, actual - cantidad);
        }
      });

      setProductos(productosNormalizados);
      setStockCalculadoPorProducto(stockMap);
      setMovimientos(
        movimientosNormalizados
          .map((movimiento) => normalizeMovement(movimiento, productosIndex))
          .filter((movimiento) => movimiento.fecha)
      );

      if (productosResponse.status === 'rejected' || movimientosResponse.status === 'rejected') {
        setErrorDashboard('Se cargó parte de la información del sistema, pero algunos datos no están disponibles.');
      }
    } catch (error) {
      setErrorDashboard('No se pudo cargar la información real del sistema.');
    } finally {
      setCargandoDashboard(false);
    }
  };

  useEffect(() => {
    cargarProductosYMovimientos();
  }, []);

  const cargarInformes = async () => {
    if (seccionActual !== 'informes') return;

    setCargandoInformes(true);
    setErrorInformes('');

    try {
      const token = localStorage.getItem('access_token');
      const response = await fetch('https://beerx.onrender.com/inventario/api/movimientos/', {
        cache: 'no-store',
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (!response.ok) {
        throw new Error('No se pudieron obtener los movimientos');
      }

      const data = await response.json();
      const movimientosApi = Array.isArray(data) ? data : (data.results || []);
      const ventas = movimientosApi
        .filter((movimiento) => (movimiento.tipo_movimiento || movimiento.tipo || '').toString().toUpperCase() === 'SALIDA')
        .map((movimiento) => normalizeMovement(movimiento, productosPorId))
        .filter((movimiento) => movimiento.fecha);

      setInformes(ventas);
    } catch (error) {
      setErrorInformes('No se pudieron cargar los informes de ventas.');
    } finally {
      setCargandoInformes(false);
    }
  };

  useEffect(() => {
    const handleDatosActualizados = () => {
      cargarProductosYMovimientos();
      cargarInformes();
    };

    window.addEventListener('beerx:data-updated', handleDatosActualizados);
    return () => window.removeEventListener('beerx:data-updated', handleDatosActualizados);
  }, [seccionActual, productosPorId]);

  useEffect(() => {
    cargarInformes();
  }, [seccionActual, productosPorId]);

  const informesDia = useMemo(() => groupMovements(informes, (movimiento) => ({
    key: movimiento.fecha ? movimiento.fecha.toISOString().slice(0, 10) : 'sin-fecha',
    label: movimiento.fecha ? movimiento.fecha.toLocaleDateString('es-CO') : 'Sin fecha',
    sortValue: movimiento.fecha ? movimiento.fecha.getTime() : null,
  })), [informes]);
  const informesMes = useMemo(() => groupMovements(informes, (movimiento) => ({
    key: movimiento.fecha ? `${movimiento.fecha.getFullYear()}-${String(movimiento.fecha.getMonth() + 1).padStart(2, '0')}` : 'sin-fecha',
    label: movimiento.fecha ? movimiento.fecha.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' }) : 'Sin fecha',
    sortValue: movimiento.fecha ? (movimiento.fecha.getFullYear() * 100) + movimiento.fecha.getMonth() : null,
  })), [informes]);
  const informesAnio = useMemo(() => groupMovements(informes, (movimiento) => ({
    key: movimiento.fecha ? movimiento.fecha.getFullYear().toString() : 'sin-fecha',
    label: movimiento.fecha ? movimiento.fecha.getFullYear().toString() : 'Sin fecha',
    sortValue: movimiento.fecha ? movimiento.fecha.getFullYear() : null,
  })), [informes]);

  const resumenPeriodo = (items) => items.reduce((acc, item) => {
    acc.ventas += item.registros;
    acc.unidades += item.unidades;
    if (item.totalConocido) {
      acc.total += item.total;
    } else {
      acc.totalConocido = false;
    }
    return acc;
  }, { ventas: 0, unidades: 0, total: 0, totalConocido: true });

  const resumenDiario = useMemo(() => resumenPeriodo(informesDia), [informesDia]);
  const resumenMensual = useMemo(() => resumenPeriodo(informesMes), [informesMes]);
  const resumenAnual = useMemo(() => resumenPeriodo(informesAnio), [informesAnio]);

  const productosActivos = useMemo(() => productos.filter((producto) => producto.is_active !== false), [productos]);
  const productosDisponiblesEmpleado = useMemo(
    () => productosActivos.filter((producto) => {
      const stock = getProductStock(producto, stockCalculadoPorProducto);
      return stock === null || stock > 0;
    }),
    [productosActivos, stockCalculadoPorProducto]
  );
  const categoriasEmpleado = useMemo(
    () => [...new Set(productosDisponiblesEmpleado.map((producto) => getProductCategory(producto)))],
    [productosDisponiblesEmpleado]
  );
  const preciosEmpleado = useMemo(
    () => productosDisponiblesEmpleado
      .map((producto) => getProductPrice(producto))
      .filter((precio) => precio !== null),
    [productosDisponiblesEmpleado]
  );
  const precioMinimoEmpleado = preciosEmpleado.length > 0 ? Math.min(...preciosEmpleado) : null;
  const precioMaximoEmpleado = preciosEmpleado.length > 0 ? Math.max(...preciosEmpleado) : null;
  const destacadosEmpleado = useMemo(
    () => [...productosDisponiblesEmpleado]
      .sort((a, b) => (getProductStock(b, stockCalculadoPorProducto) ?? 0) - (getProductStock(a, stockCalculadoPorProducto) ?? 0))
      .slice(0, 6),
    [productosDisponiblesEmpleado, stockCalculadoPorProducto]
  );
  const totalProductos = productosActivos.length;
  const productosConStock = useMemo(() => productosActivos.map((producto) => ({
    ...producto,
    stockActual: getProductStock(producto, stockCalculadoPorProducto),
    stockMinimo: getProductMinStock(producto),
  })), [productosActivos, stockCalculadoPorProducto]);
  const stockBajo = productosConStock.filter((producto) => producto.stockActual !== null && producto.stockMinimo !== null && producto.stockActual <= producto.stockMinimo);
  const unidadesEnStock = productosConStock.reduce((acc, producto) => acc + (producto.stockActual ?? 0), 0);
  const movimientosTotales = movimientos.length;
  const actividadReciente = [...movimientos].sort((a, b) => {
    const timeA = a.fecha ? a.fecha.getTime() : 0;
    const timeB = b.fecha ? b.fecha.getTime() : 0;
    return timeB - timeA;
  }).slice(0, 3);

  const VistaResumenAdmin = () => (
    <>
      <header className="main-header">
        <h1>Panel de Administración</h1>
        <p>Resumen global del sistema BeerX</p>
      </header>

      {cargandoDashboard ? (
        <div className="report-loading-card">Cargando información del sistema...</div>
      ) : errorDashboard ? (
        <div className="report-error-card">{errorDashboard}</div>
      ) : (
        <>
          <div className="metrics-grid">
            <div className="metric-card">
              <div className="metric-header">
                <h3>Total Productos</h3>
                <div className="icon-box orange-light"><Box size={18} color="#D97706" /></div>
              </div>
              <h2>{totalProductos}</h2><p className="metric-desc">productos activos</p>
            </div>
            <div className="metric-card">
              <div className="metric-header">
                <h3>Stock Bajo</h3>
                <div className="icon-box red-light"><AlertTriangle size={18} color="#EF4444" /></div>
              </div>
              <h2>{stockBajo.length}</h2><p className="metric-desc">por debajo del mínimo</p>
            </div>
            <div className="metric-card">
              <div className="metric-header">
                <h3>Movimientos</h3>
                <div className="icon-box brown-light"><ArrowDownUp size={18} color="#8B5A2B" /></div>
              </div>
              <h2>{movimientosTotales}</h2><p className="metric-desc">registros de inventario</p>
            </div>
            <div className="metric-card">
              <div className="metric-header">
                <h3>Unidades en Stock</h3>
                <div className="icon-box brown-light"><TrendingUp size={18} color="#8B5A2B" /></div>
              </div>
              <h2>{unidadesEnStock}</h2><p className="metric-desc">unidades totales</p>
            </div>
          </div>

          <div className="bottom-grid">
            <div className="alert-card">
              <div className="card-title"><AlertTriangle size={20} /><h3>Alertas de Stock</h3></div>
              {stockBajo.length > 0 ? (
                <div className="dashboard-alert-list">
                  {stockBajo.slice(0, 5).map((producto) => (
                    <div key={producto.id} className="dashboard-alert-item">
                      <span>{getProductName(producto)}</span>
                      <strong>{producto.stockActual} / {producto.stockMinimo}</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="alert-text">No hay productos por debajo del mínimo configurado.</p>
              )}
            </div>
            <div className="activity-card">
              <div className="card-title"><Clock size={20} color="#D97706" /><h3>Actividad Reciente</h3></div>
              {actividadReciente.length > 0 ? (
                actividadReciente.map((movimiento) => (
                  <div className="activity-item" key={movimiento.id}>
                    <div className="activity-dot green"></div>
                    <div className="activity-details">
                      <div className="activity-row">
                        <h4>{movimiento.producto}</h4><span className="badge green-badge">{movimiento.tipoLabel}</span>
                      </div>
                      <p>{movimiento.tipoLabel} de {movimiento.cantidad} unidades</p>
                      <small>{movimiento.usuario} • {movimiento.fechaTexto}</small>
                    </div>
                  </div>
                ))
              ) : (
                <p className="alert-text">Aún no hay movimientos registrados.</p>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );

  const VistaResumenEmpleado = () => (
    <>
      <header className="main-header">
        <h1>Bienvenido, Empleado</h1>
        <p>Explora el catálogo y realiza tus compras</p>
      </header>

      {cargandoDashboard ? (
        <div className="report-loading-card">Preparando tu tienda...</div>
      ) : errorDashboard ? (
        <div className="report-error-card">{errorDashboard}</div>
      ) : (
        <>
          <section className="customer-hero-card">
            <div className="customer-hero-content">
              <Store size={36} color="#D97706" />
              <div>
                <h2>Tu tienda esta lista</h2>
                <p>{productosDisponiblesEmpleado.length} productos disponibles para compra inmediata.</p>
              </div>
            </div>
            <div className="customer-hero-actions">
              <button className="primary-button" onClick={() => setSeccionActual('ventas')}>
                <ShoppingCart size={18} /> Ir a Ventas
              </button>
              <button className="secondary-button" onClick={() => setSeccionActual('productos')}>
                <Package size={18} /> Ver Catalogo
              </button>
            </div>
          </section>

          <div className="metrics-grid customer-metrics-grid">
            <div className="metric-card">
              <div className="metric-header">
                <h3>Productos Disponibles</h3>
                <div className="icon-box orange-light"><Box size={18} color="#D97706" /></div>
              </div>
              <h2>{productosDisponiblesEmpleado.length}</h2>
              <p className="metric-desc">listos para enviar</p>
            </div>
            <div className="metric-card">
              <div className="metric-header">
                <h3>Categorias</h3>
                <div className="icon-box brown-light"><Package size={18} color="#8B5A2B" /></div>
              </div>
              <h2>{categoriasEmpleado.length}</h2>
              <p className="metric-desc">estilos para todos los gustos</p>
            </div>
            <div className="metric-card">
              <div className="metric-header">
                <h3>Rango de Precios</h3>
                <div className="icon-box red-light"><TrendingUp size={18} color="#EF4444" /></div>
              </div>
              <h2>{precioMinimoEmpleado === null ? 'N/D' : `${formatCurrency(precioMinimoEmpleado)} - ${formatCurrency(precioMaximoEmpleado)}`}</h2>
              <p className="metric-desc">precios actualizados</p>
            </div>
          </div>

          <section className="customer-showcase-card">
            <div className="card-title">
              <ShoppingCart size={20} color="#D97706" />
              <h3>Destacados para Hoy</h3>
            </div>
            {destacadosEmpleado.length > 0 ? (
              <div className="customer-products-grid">
                {destacadosEmpleado.map((producto) => (
                  <article key={producto.id} className="customer-product-card">
                    <h4>{getProductName(producto)}</h4>
                    <p className="customer-product-category">{getProductCategory(producto)}</p>
                    <div className="customer-product-footer">
                      {(() => {
                        const stockActual = getProductStock(producto, stockCalculadoPorProducto) ?? 0;

                        return (
                          <>
                            <strong>{getProductPrice(producto) === null ? 'N/D' : formatCurrency(getProductPrice(producto))}</strong>
                            <span className={`stock-level-pill ${getStockLevelClass(stockActual)}`}>Stock: {stockActual}</span>
                          </>
                        );
                      })()}
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="alert-text">Aun no hay productos disponibles en este momento.</p>
            )}
          </section>
        </>
      )}
    </>
  );

  return (
    <div className="dashboard-layout">
      <aside className="sidebar">
        <div className="sidebar-header">
          <div className="logo-container-small"><Beer size={20} color="#FFF" /></div>
          <div><h2 className="brand-name">BeerX</h2><p className="brand-subtitle">{esAdmin ? 'Inventario' : 'Tienda en linea'}</p></div>
        </div>

        <nav className="sidebar-nav">
          <button className={`nav-item ${seccionActual === 'resumen' ? 'active' : ''}`} onClick={() => setSeccionActual('resumen')}>
            <LayoutDashboard size={20} /> {esAdmin ? 'Dashboard' : 'Inicio'}
          </button>
          
          <button className={`nav-item ${seccionActual === 'productos' ? 'active' : ''}`} onClick={() => setSeccionActual('productos')}>
            <Package size={20} /> {esAdmin ? 'Productos' : 'Catalogo'}
          </button>
          
          {esAdmin && (
            <button className={`nav-item ${seccionActual === 'entradas' ? 'active' : ''}`} onClick={() => setSeccionActual('entradas')}>
              <Truck size={20} /> Ingresos de Stock
            </button>
          )}
          
          <button className={`nav-item ${seccionActual === 'ventas' ? 'active' : ''}`} onClick={() => setSeccionActual('ventas')}>
            <ShoppingCart size={20} /> {esAdmin ? 'Ventas' : 'Ventas'}
          </button>
          
          {esAdmin && (
            <button className={`nav-item ${seccionActual === 'informes' ? 'active' : ''}`} onClick={() => setSeccionActual('informes')}>
              <BarChart3 size={20} /> Informes
            </button>
          )}

          {/* NUEVO BOTÓN DE USUARIOS (Solo Admin) */}
          {esAdmin && (
            <button className={`nav-item ${seccionActual === 'usuarios' ? 'active' : ''}`} onClick={() => setSeccionActual('usuarios')}>
              <Users size={20} /> Usuarios
            </button>
          )}
        </nav>

        <div className="sidebar-footer">
          <div className="user-profile">
            <div className="avatar">U</div>
            <div className="user-info">
              <p className="user-name">Usuario</p>
              <p className="user-role">{esAdmin ? 'Administrador' : 'Empleado'}</p>
            </div>
          </div>
          <button onClick={onLogout} className="logout-btn">
            <LogOut size={18} /> Cerrar sesión
          </button>
        </div>
      </aside>

      <main className="main-content">
        {seccionActual === 'resumen' && (esAdmin ? <VistaResumenAdmin /> : <VistaResumenEmpleado />)}
        {seccionActual === 'productos' && <Productos />}
        {seccionActual === 'entradas' && <Entradas />}
        {seccionActual === 'ventas' && <Ventas rol={rol} />}
        {seccionActual === 'informes' && esAdmin && <Informes informes={informes} informesDia={informesDia} informesMes={informesMes} informesAnio={informesAnio} cargandoInformes={cargandoInformes} errorInformes={errorInformes} />}
        {seccionActual === 'usuarios' && <Usuarios />}
      </main>
    </div>
  );
}