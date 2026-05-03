import { useState, useEffect, useMemo } from 'react';
import { ShoppingCart, Tag, Package, Plus, Minus } from 'lucide-react';

export default function Ventas({ rol: rolProp }) {
  const [productos, setProductos] = useState([]);
  const [stockCalculadoPorProducto, setStockCalculadoPorProducto] = useState({});
  const [productoSeleccionado, setProductoSeleccionado] = useState('');
  const [cantidad, setCantidad] = useState('');
  const [loading, setLoading] = useState(false);

  const rol = rolProp || localStorage.getItem('rol') || '2';
  const esAdmin = rol === '1';

  const getPrecioProducto = (producto) => {
    const precio = Number(producto?.precio_unitario ?? producto?.precio ?? producto?.price ?? 0);
    return Number.isFinite(precio) ? precio : 0;
  };

  const getStockProducto = (producto) => {
    const rawStock = producto?.stock_actual
      ?? producto?.stock
      ?? producto?.existencias
      ?? producto?.cantidad_stock
      ?? producto?.cantidad
      ?? producto?.unidades
      ?? producto?.inventario;
    const stock = Number(rawStock);
    if (Number.isFinite(stock)) return stock;

    const stockCalculado = Number(stockCalculadoPorProducto[String(producto?.id)]);
    return Number.isFinite(stockCalculado) ? stockCalculado : null;
  };

  const getStockLevelClass = (stock) => {
    if (!Number.isFinite(stock) || stock <= 0) return 'stock-level-low';
    if (stock <= 10) return 'stock-level-medium';
    return 'stock-level-high';
  };

  useEffect(() => {
    const token = localStorage.getItem('access_token');
    fetch('https://beerx.onrender.com/inventario/api/productos/', {
      headers: { 'Authorization': `Bearer ${token}` }
    })
    .then(res => res.json())
    .then((data) => {
      const lista = Array.isArray(data) ? data : (data.results || []);
      setProductos(lista.filter((p) => p.is_active !== false));
    });
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('access_token');
    fetch('https://beerx.onrender.com/inventario/api/movimientos/', {
      headers: { 'Authorization': `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((data) => {
        const movimientos = Array.isArray(data) ? data : (data.results || []);
        const stockMap = {};

        movimientos.forEach((mov) => {
          const productoId = String(
            mov.producto_id
            ?? mov.product_id
            ?? mov.producto?.id
            ?? mov.producto
            ?? mov.product
            ?? ''
          );

          if (!productoId) return;

          const cantidadMovimiento = Number(mov.cantidad ?? mov.cantidad_vendida ?? mov.amount ?? 0);
          const cantidad = Number.isFinite(cantidadMovimiento) ? cantidadMovimiento : 0;
          const tipo = (mov.tipo_movimiento || mov.tipo || '').toString().toUpperCase();

          if (!stockMap[productoId]) {
            stockMap[productoId] = 0;
          }

          if (tipo === 'ENTRADA') {
            stockMap[productoId] += cantidad;
          } else if (tipo === 'SALIDA') {
            stockMap[productoId] -= cantidad;
          }
        });

        setStockCalculadoPorProducto(stockMap);
      })
      .catch(() => {
        setStockCalculadoPorProducto({});
      });
  }, []);

  const productosDisponibles = useMemo(
    () => productos.filter((producto) => {
      const stock = getStockProducto(producto);
      return stock === null || stock > 0;
    }),
    [productos]
  );

  const productoActual = productos.find((producto) => String(producto.id) === String(productoSeleccionado));
  const cantidadNumerica = Number(cantidad || 0);
  const precioUnitario = productoActual ? getPrecioProducto(productoActual) : 0;
  const totalEstimado = precioUnitario * (Number.isFinite(cantidadNumerica) ? cantidadNumerica : 0);

  const handleVenta = async (e) => {
    e.preventDefault();
    if (!productoSeleccionado || !cantidad || cantidadNumerica <= 0) return;

    setLoading(true);
    const token = localStorage.getItem('access_token');

    // Cambiamos la observación dependiendo de quién lo haga
    const observacion = esAdmin
      ? 'Venta registrada por administrador' 
      : 'Compra realizada por cliente en plataforma';

    try {
      const response = await fetch('https://beerx.onrender.com/inventario/api/movimientos/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ 
          producto: productoSeleccionado, 
          tipo_movimiento: 'SALIDA', 
          cantidad: cantidadNumerica,
          observaciones: observacion 
        })
      });

      if (response.ok) {
        // Mensaje dinámico
        alert(esAdmin ? '¡Venta registrada con éxito!' : '¡Compra realizada con éxito! Tu pedido está en proceso.');
        setProductoSeleccionado('');
        setCantidad('');
        window.dispatchEvent(new CustomEvent('beerx:data-updated'));
      } else {
        alert('Error al procesar la solicitud. Verifica la disponibilidad.');
      }
    } catch (error) {
      alert('Error de conexión.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="view-header">
        <div>
          {/* TÍTULOS DINÁMICOS */}
          <h1>{esAdmin ? 'Registrar Venta' : 'Realizar Compra'}</h1>
          <p style={{ color: '#6B7280', marginTop: '4px' }}>
            {esAdmin ? 'Descuenta productos del inventario' : 'Selecciona tu bebida y la cantidad que deseas llevar'}
          </p>
        </div>
      </div>

      <div className="purchase-layout">
        <div className="purchase-card">
          <form onSubmit={handleVenta} className="purchase-form">
            <div className="input-group">
              <label className="label">Seleccionar Producto</label>
              <select
                className="form-select"
                value={productoSeleccionado}
                onChange={(e) => setProductoSeleccionado(e.target.value)}
                required
              >
                <option value="">-- Elige tu cerveza --</option>
                {productosDisponibles.map((prod) => (
                  <option key={prod.id} value={prod.id}>
                    {prod.nombre} - ${getPrecioProducto(prod).toLocaleString('es-CO')}
                  </option>
                ))}
              </select>
            </div>

            <div className="input-group">
              <label className="label">Cantidad</label>
              <div className="purchase-quantity-wrap">
                <button
                  type="button"
                  className="purchase-qty-btn"
                  onClick={() => setCantidad((prev) => String(Math.max(1, (Number(prev) || 1) - 1)))}
                  aria-label="Disminuir cantidad"
                >
                  <Minus size={14} />
                </button>
                <input
                  type="number"
                  className="input purchase-quantity-input"
                  placeholder="Ej: 3"
                  min="1"
                  step="1"
                  value={cantidad}
                  onChange={(e) => setCantidad(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="purchase-qty-btn"
                  onClick={() => setCantidad((prev) => String(Math.max(1, (Number(prev) || 0) + 1)))}
                  aria-label="Aumentar cantidad"
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>

            <div className="purchase-summary">
              <div>
                <span>Producto</span>
                <strong>{productoActual?.nombre || 'Sin seleccionar'}</strong>
              </div>
              <div>
                <span>Precio unitario</span>
                <strong>${precioUnitario.toLocaleString('es-CO')}</strong>
              </div>
              <div>
                <span>Total estimado</span>
                <strong>${totalEstimado.toLocaleString('es-CO')}</strong>
              </div>
            </div>

            <button type="submit" className="primary-button purchase-submit-btn" disabled={loading || !productoSeleccionado || cantidadNumerica <= 0}>
              <ShoppingCart size={18} />
              {loading ? 'Procesando...' : (esAdmin ? 'Confirmar Venta' : 'Finalizar Compra')}
            </button>
          </form>
        </div>

        <aside className="purchase-catalog-card">
          <div className="purchase-catalog-title">
            <Package size={18} />
            <h3>Disponibles para Comprar</h3>
          </div>
          {productosDisponibles.length > 0 ? (
            <div className="purchase-product-list">
              {productosDisponibles.map((producto) => (
                (() => {
                  const stockActual = getStockProducto(producto) ?? 0;

                  return (
                    <button
                      key={producto.id}
                      type="button"
                      className={`purchase-product-item ${String(productoSeleccionado) === String(producto.id) ? 'active' : ''}`}
                      onClick={() => setProductoSeleccionado(String(producto.id))}
                    >
                      <div>
                        <h4>{producto.nombre}</h4>
                        <p><Tag size={12} /> ${getPrecioProducto(producto).toLocaleString('es-CO')}</p>
                      </div>
                      <span className={`stock-level-pill ${getStockLevelClass(stockActual)}`}>Stock {stockActual}</span>
                    </button>
                  );
                })()
              ))}
            </div>
          ) : (
            <div className="sales-empty-state">No hay productos disponibles</div>
          )}
        </aside>
      </div>
    </div>
  );
}