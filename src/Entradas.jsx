import { useState, useEffect, useMemo } from 'react';
import { Truck, PlusCircle, Box, AlertTriangle, Package } from 'lucide-react';

export default function Entradas() {
  const [productos, setProductos] = useState([]);
  const [stockCalculadoPorProducto, setStockCalculadoPorProducto] = useState({});
  const [productoSeleccionado, setProductoSeleccionado] = useState('');
  const [cantidad, setCantidad] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingVista, setLoadingVista] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('access_token');
    const cargarVista = async () => {
      setLoadingVista(true);

      try {
        const [productosResponse, movimientosResponse] = await Promise.allSettled([
          fetch('https://beerx.onrender.com/inventario/api/productos/', {
            headers: { 'Authorization': `Bearer ${token}` }
          }),
          fetch('https://beerx.onrender.com/inventario/api/movimientos/', {
            headers: { 'Authorization': `Bearer ${token}` }
          })
        ]);

        let productosData = [];
        let movimientosData = [];

        if (productosResponse.status === 'fulfilled' && productosResponse.value.ok) {
          const data = await productosResponse.value.json();
          productosData = Array.isArray(data) ? data : (data.results || []);
        }

        if (movimientosResponse.status === 'fulfilled' && movimientosResponse.value.ok) {
          const data = await movimientosResponse.value.json();
          movimientosData = Array.isArray(data) ? data : (data.results || []);
        }

        const productosActivos = productosData.filter((p) => p.is_active !== false);
        const stockMap = {};

        movimientosData.forEach((mov) => {
          const productoId = String(
            mov.producto_id
            ?? mov.product_id
            ?? mov.producto?.id
            ?? mov.producto
            ?? mov.product
            ?? ''
          );

          if (!productoId) return;

          const tipo = (mov.tipo_movimiento || mov.tipo || '').toString().toUpperCase();
          const cantidadMovimiento = Number(mov.cantidad ?? mov.cantidad_vendida ?? mov.amount ?? 0);
          const cantidadNormalizada = Number.isFinite(cantidadMovimiento) ? cantidadMovimiento : 0;

          if (!stockMap[productoId]) {
            stockMap[productoId] = 0;
          }

          if (tipo === 'ENTRADA') {
            stockMap[productoId] += cantidadNormalizada;
          }

          if (tipo === 'SALIDA') {
            stockMap[productoId] -= cantidadNormalizada;
          }
        });

        setProductos(productosActivos);
        setStockCalculadoPorProducto(stockMap);
      } finally {
        setLoadingVista(false);
      }
    };

    cargarVista();
  }, []);

  const getStockProducto = (producto) => {
    const rawStock = producto.stock_actual
      ?? producto.stock
      ?? producto.existencias
      ?? producto.cantidad_stock
      ?? producto.cantidad
      ?? producto.unidades
      ?? producto.inventario;
    const stockDirecto = Number(rawStock);

    if (Number.isFinite(stockDirecto)) {
      return stockDirecto;
    }

    const stockCalculado = Number(stockCalculadoPorProducto[String(producto.id)]);
    return Number.isFinite(stockCalculado) ? stockCalculado : 0;
  };

  const productosConStock = useMemo(
    () => productos.map((producto) => ({ ...producto, stockActual: getStockProducto(producto) })),
    [productos, stockCalculadoPorProducto]
  );

  const totalUnidades = useMemo(
    () => productosConStock.reduce((acc, producto) => acc + (producto.stockActual || 0), 0),
    [productosConStock]
  );

  const stockBajo = useMemo(
    () => productosConStock.filter((producto) => {
      const minimo = Number(producto.stock_minimo ?? producto.min_stock ?? 5);
      return Number.isFinite(minimo) && producto.stockActual <= minimo;
    }),
    [productosConStock]
  );

  const handleEntrada = async (e) => {
    e.preventDefault();
    if (!productoSeleccionado || !cantidad) return;
    const cantidadNumerica = Number(cantidad);

    if (!Number.isFinite(cantidadNumerica) || cantidadNumerica <= 0) {
      return;
    }

    setLoading(true);
    const token = localStorage.getItem('access_token');

    try {
      const response = await fetch('https://beerx.onrender.com/inventario/api/movimientos/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          producto: productoSeleccionado,
          tipo_movimiento: 'ENTRADA',
          cantidad: cantidadNumerica,
          observaciones: 'Ingreso de mercancía al almacén'
        })
      });

      if (response.ok) {
        alert('¡Stock agregado con éxito! El inventario ha sido actualizado.');
        setProductoSeleccionado('');
        setCantidad('');
        window.dispatchEvent(new CustomEvent('beerx:data-updated'));

        setProductos((prevProductos) => prevProductos.map((producto) => (
          String(producto.id) === String(productoSeleccionado)
            ? { ...producto, stock_actual: getStockProducto(producto) + Number(cantidadNumerica) }
            : producto
        )));
      } else {
        const errorData = await response.json();
        alert(`Error al agregar stock:\n${JSON.stringify(errorData)}`);
      }
    } catch (error) {
      alert('Error de conexión con el servidor.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="sales-view">
      <div className="view-header">
        <div>
          <h1>Ingresar Mercancía</h1>
          <p style={{ color: '#6B7280', marginTop: '4px' }}>Agrega nuevo stock a tus productos existentes</p>
        </div>
      </div>

      {loadingVista ? (
        <div className="report-loading-card">Cargando vista de inventario...</div>
      ) : (
        <>
          <div className="metrics-grid customer-metrics-grid">
            <div className="metric-card">
              <div className="metric-header">
                <h3>Productos Activos</h3>
                <div className="icon-box orange-light"><Package size={18} color="#D97706" /></div>
              </div>
              <h2>{productosConStock.length}</h2>
              <p className="metric-desc">listos para reabastecer</p>
            </div>
            <div className="metric-card">
              <div className="metric-header">
                <h3>Unidades en Inventario</h3>
                <div className="icon-box brown-light"><Box size={18} color="#8B5A2B" /></div>
              </div>
              <h2>{totalUnidades}</h2>
              <p className="metric-desc">stock total acumulado</p>
            </div>
            <div className="metric-card">
              <div className="metric-header">
                <h3>Stock Bajo</h3>
                <div className="icon-box red-light"><AlertTriangle size={18} color="#EF4444" /></div>
              </div>
              <h2>{stockBajo.length}</h2>
              <p className="metric-desc">requieren ingreso pronto</p>
            </div>
          </div>

          <div className="purchase-layout">
            <div className="purchase-card">
              <form onSubmit={handleEntrada} className="purchase-form">
                <div className="input-group">
                  <label className="label">Producto a reabastecer</label>
                  <select
                    className="form-select"
                    value={productoSeleccionado}
                    onChange={(e) => setProductoSeleccionado(e.target.value)}
                    required
                  >
                    <option value="">-- Selecciona el producto --</option>
                    {productosConStock.map((prod) => (
                      <option key={prod.id} value={prod.id}>
                        {prod.nombre} (Stock: {prod.stockActual})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="input-group">
                  <label className="label">Cantidad que ingresa</label>
                  <input
                    type="number"
                    className="input"
                    placeholder="Ej: 50"
                    min="1"
                    step="1"
                    value={cantidad}
                    onChange={(e) => setCantidad(e.target.value)}
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="primary-button"
                  disabled={loading}
                  style={{ backgroundColor: '#059669', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}
                >
                  {loading ? <Truck size={18} /> : <PlusCircle size={18} />}
                  {loading ? 'Procesando...' : 'Agregar al Inventario'}
                </button>
              </form>
            </div>

            <aside className="purchase-catalog-card">
              <div className="purchase-catalog-title">
                <Package size={18} />
                <h3>Stock Actual por Producto</h3>
              </div>
              {productosConStock.length > 0 ? (
                <div className="purchase-product-list">
                  {productosConStock.map((producto) => {
                    const stockActual = producto.stockActual;
                    return (
                      <button
                        key={producto.id}
                        type="button"
                        className={`purchase-product-item ${String(productoSeleccionado) === String(producto.id) ? 'active' : ''}`}
                        onClick={() => setProductoSeleccionado(String(producto.id))}
                      >
                        <div>
                          <h4>{producto.nombre}</h4>
                          <p>SKU: {producto.sku || 'N/A'}</p>
                        </div>
                        <span className={`stock-level-pill ${stockActual <= 0 ? 'stock-level-low' : stockActual <= 10 ? 'stock-level-medium' : 'stock-level-high'}`}>
                          Stock {stockActual}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="sales-empty-state">No hay productos para mostrar</div>
              )}
            </aside>
          </div>
        </>
      )}
    </div>
  );
}