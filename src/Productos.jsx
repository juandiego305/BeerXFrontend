import { useState, useEffect } from 'react';
import { Plus, Edit2, Trash2, CheckCircle, X, Search } from 'lucide-react';

const UNIDADES_MEDIDA = ['UNIDAD', 'LITRO', 'KG', 'CAJA', 'PAQUETE'];

const normalizarCategoriasDesdeProductos = (listaProductos = []) => {
  const categoriasMap = new Map();

  listaProductos.forEach((producto) => {
    const categoriaId = producto.categoria;
    const categoriaNombre = producto.categoria_nombre || `Categoria ${categoriaId ?? ''}`;

    if (categoriaId !== null && categoriaId !== undefined && categoriaId !== '') {
      categoriasMap.set(String(categoriaId), { id: categoriaId, nombre: categoriaNombre });
    }
  });

  return [...categoriasMap.values()];
};

const normalizarCategoriasDesdeApi = (data) => {
  const lista = Array.isArray(data) ? data : (data?.results || []);

  return lista
    .map((categoria) => {
      const id = categoria.id ?? categoria.pk ?? categoria.value ?? categoria.codigo;
      const nombre = categoria.nombre || categoria.name || categoria.descripcion || categoria.label;

      if (id === null || id === undefined || !nombre) {
        return null;
      }

      return { id, nombre };
    })
    .filter(Boolean);
};

export default function Productos() {
  const [productos, setProductos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Estados para los filtros
  const [busqueda, setBusqueda] = useState('');
  const [filtroCategoria, setFiltroCategoria] = useState('');

  // Leemos el rol desde la memoria (1 = Admin, 2 = Empleado)
  const rol = localStorage.getItem('rol') || '1';
  const esAdmin = rol === '1';

  // Estados para el Modal (Formulario)
  const [showModal, setShowModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  
  // CORRECCIÓN: Cambiado 'precio' a 'precio_unitario'
  const [formData, setFormData] = useState({
    id: null,
    nombre: '',
    precio_unitario: '',
    sku: '',
    unidad_medida: 'UNIDAD',
    categoria: '' 
  });

  useEffect(() => {
    fetchProductos();
  }, []);

  // ==========================================
  // OBTENER PRODUCTOS (GET)
  // ==========================================
  const fetchProductos = async () => {
    try {
      const token = localStorage.getItem('access_token');
      const response = await fetch('https://beerx.onrender.com/inventario/api/productos/', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await response.json();
      if (response.ok) {
        const listaProductos = Array.isArray(data) ? data : (data.results || []);
        setProductos(listaProductos);

        const fallbackCategorias = normalizarCategoriasDesdeProductos(listaProductos);

        try {
          const categoriasResponse = await fetch('https://beerx.onrender.com/inventario/api/categorias/', {
            headers: { 'Authorization': `Bearer ${token}` }
          });

          if (categoriasResponse.ok) {
            const categoriasData = await categoriasResponse.json();
            const categoriasNormalizadas = normalizarCategoriasDesdeApi(categoriasData);
            setCategorias(categoriasNormalizadas.length > 0 ? categoriasNormalizadas : fallbackCategorias);
          } else {
            setCategorias(fallbackCategorias);
          }
        } catch {
          setCategorias(fallbackCategorias);
        }
      }
    } catch (error) {
      console.error("Error cargando productos", error);
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // CREAR O ACTUALIZAR PRODUCTO (POST / PATCH)
  // ==========================================
  const handleSubmit = async (e) => {
    e.preventDefault();
    const token = localStorage.getItem('access_token');
    
    const url = isEditing 
      ? `https://beerx.onrender.com/inventario/api/productos/${formData.id}/`
      : 'https://beerx.onrender.com/inventario/api/productos/';
    
    const method = isEditing ? 'PATCH' : 'POST';

    // CORRECCIÓN: Enviamos 'precio_unitario' como lo pide tu base de datos
    const payload = {
      nombre: formData.nombre,
      precio_unitario: formData.precio_unitario, 
      sku: formData.sku,
      unidad_medida: formData.unidad_medida,
      categoria: Number.isNaN(Number(formData.categoria)) ? formData.categoria : Number(formData.categoria)
    };

    try {
      const response = await fetch(url, {
        method: method,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });

      if (response.ok) {
        alert(isEditing ? 'Producto actualizado' : 'Producto creado con éxito');
        setShowModal(false);
        fetchProductos(); 
      } else {
        const errorData = await response.json();
        alert(`Error del servidor:\n${JSON.stringify(errorData, null, 2)}`);
      }
    } catch (error) {
      alert('Error de conexión con el servidor.');
    }
  };

  // ==========================================
  // ACTIVAR O DESACTIVAR PRODUCTO
  // ==========================================
  const handleToggleStatus = async (producto) => {
    const token = localStorage.getItem('access_token');
    
    const url = producto.is_active 
      ? `https://beerx.onrender.com/inventario/api/productos/${producto.id}/`
      : `https://beerx.onrender.com/inventario/api/productos/${producto.id}/activar/`;
    
    const method = producto.is_active ? 'DELETE' : 'POST';

    try {
      const response = await fetch(url, {
        method: method,
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (response.ok) fetchProductos(); 
      else alert('Hubo un error al cambiar el estado del producto.');
    } catch (error) {
      alert('Error de conexión con el servidor.');
    }
  };

  // ==========================================
  // MANEJO DE MODALES
  // ==========================================
  const openCreateModal = () => {
    const categoriaDefault = categorias[0]?.id ?? normalizarCategoriasDesdeProductos(productos)[0]?.id ?? '';
    setFormData({ id: null, nombre: '', precio_unitario: '', sku: '', unidad_medida: 'UNIDAD', categoria: categoriaDefault });
    setIsEditing(false);
    setShowModal(true);
  };

  const openEditModal = (prod) => {
    // CORRECCIÓN: Leemos 'precio_unitario' del objeto que viene de la BD
    setFormData({ 
      id: prod.id, 
      nombre: prod.nombre, 
      precio_unitario: prod.precio_unitario || '', 
      sku: prod.sku || '', 
      unidad_medida: prod.unidad_medida || 'UNIDAD', 
      categoria: prod.categoria || categorias[0]?.id || '' 
    });
    setIsEditing(true);
    setShowModal(true);
  };

  // ==========================================
  // FILTROS Y BÚSQUEDA
  // ==========================================
  const productosVisibles = esAdmin
    ? productos
    : productos.filter((prod) => prod.is_active !== false);

  const categoriasDisponibles = [...new Set(productosVisibles.map(p => p.categoria_nombre || p.categoria).filter(Boolean))];

  const productosFiltrados = productosVisibles.filter((prod) => {
    const texto = busqueda.toLowerCase();
    const matchBusqueda = prod.nombre.toLowerCase().includes(texto) || (prod.sku && prod.sku.toLowerCase().includes(texto));
    const catProducto = prod.categoria_nombre || prod.categoria;
    const matchCategoria = filtroCategoria === '' || String(catProducto) === String(filtroCategoria);
    return matchBusqueda && matchCategoria;
  });

  return (
    <div>
      {/* CABECERA */}
      <div className="view-header">
        <div>
          <h1>Catálogo de Productos</h1>
          <p>Gestiona tus cervezas y bebidas</p>
        </div>
        
        <div style={{ display: 'flex', gap: '15px', alignItems: 'center' }}>
          <div style={{ position: 'relative' }}>
            <Search size={18} color="#9CA3AF" style={{ position: 'absolute', left: '10px', top: '15px' }} />
            <input 
              type="text" 
              placeholder="Buscar producto..." 
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              style={{ padding: '12px 12px 12px 36px', borderRadius: '8px', border: '1px solid #E5E7EB', outline: 'none', width: '220px', fontSize: '14px' }}
            />
          </div>

          <select 
            value={filtroCategoria} 
            onChange={(e) => setFiltroCategoria(e.target.value)}
            style={{ padding: '0 15px', height: '44px', borderRadius: '8px', border: '1px solid #E5E7EB', outline: 'none', fontSize: '14px', backgroundColor: '#FFF', cursor: 'pointer' }}
          >
            <option value="">Todas las categorías</option>
            {categoriasDisponibles.map((cat, index) => (
              <option key={index} value={cat}>{cat}</option>
            ))}
          </select>

          {esAdmin && (
            <button className="primary-button" onClick={openCreateModal} style={{ width: 'auto', padding: '0 20px', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Plus size={18} /> Nuevo Producto
            </button>
          )}
        </div>
      </div>

      {/* TABLA */}
      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>SKU</th>
              <th>Nombre</th>
              <th>Categoría</th>
              <th>Precio</th>
              <th>Estado</th>
              {esAdmin && <th>Acciones</th>}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={esAdmin ? "7" : "6"} style={{ textAlign: 'center' }}>Cargando...</td></tr>
            ) : productosFiltrados.length > 0 ? (
              productosFiltrados.map((prod) => (
                <tr key={prod.id}>
                  <td>#{prod.id}</td>
                  <td style={{ color: '#6B7280', fontSize: '13px' }}>{prod.sku || 'N/A'}</td>
                  <td style={{ fontWeight: '500' }}>{prod.nombre}</td>
                  <td style={{ color: '#6B7280' }}>{prod.categoria_nombre || prod.categoria || 'N/A'}</td>
                  
                  {/* CORRECCIÓN: Mostramos 'precio_unitario' */}
                  <td style={{ fontWeight: '500' }}>${prod.precio_unitario || '0.00'}</td>
                  
                  <td>
                    <span className={`status-badge ${prod.is_active ? 'status-active' : 'status-inactive'}`}>
                      {prod.is_active ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  
                  {esAdmin && (
                    <td className="actions-cell">
                      <button className="action-btn btn-edit" title="Editar" onClick={() => openEditModal(prod)}>
                        <Edit2 size={16} />
                      </button>
                      
                      {prod.is_active ? (
                        <button className="action-btn btn-danger" title="Desactivar" onClick={() => handleToggleStatus(prod)}>
                          <Trash2 size={16} />
                        </button>
                      ) : (
                        <button className="action-btn btn-success" title="Reactivar" onClick={() => handleToggleStatus(prod)}>
                          <CheckCircle size={16} />
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))
            ) : (
              <tr><td colSpan={esAdmin ? "7" : "6"} style={{ textAlign: 'center' }}>No se encontraron productos.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* MODAL */}
      {showModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '500px' }}>
            <div className="modal-header">
              <h2>{isEditing ? 'Editar Producto' : 'Crear Nuevo Producto'}</h2>
              <button className="close-btn" onClick={() => setShowModal(false)}>
                <X size={20} />
              </button>
            </div>
            
            <form onSubmit={handleSubmit}>
              
              <div className="row">
                <div className="input-group">
                  <label className="label">Nombre del producto</label>
                  <input 
                    type="text" className="input" placeholder="Ej: Corona Extra" required
                    value={formData.nombre} onChange={(e) => setFormData({...formData, nombre: e.target.value})}
                  />
                </div>
                <div className="input-group">
                  <label className="label">Código SKU</label>
                  <input 
                    type="text" className="input" placeholder="Ej: CERV-COR-01" required
                    value={formData.sku} onChange={(e) => setFormData({...formData, sku: e.target.value})}
                  />
                </div>
              </div>

              <div className="row">
                <div className="input-group">
                  <label className="label">Precio Unitario ($)</label>
                  <input 
                    type="number" className="input" placeholder="Ej: 5000" required step="0.01"
                    value={formData.precio_unitario} onChange={(e) => setFormData({...formData, precio_unitario: e.target.value})}
                  />
                </div>
                <div className="input-group">
                  <label className="label">Unidad de Medida</label>
                  <select
                    className="form-select"
                    required
                    value={formData.unidad_medida}
                    onChange={(e) => setFormData({ ...formData, unidad_medida: e.target.value })}
                  >
                    {UNIDADES_MEDIDA.map((unidad) => (
                      <option key={unidad} value={unidad}>{unidad}</option>
                    ))}
                    {!UNIDADES_MEDIDA.includes(formData.unidad_medida) && (
                      <option value={formData.unidad_medida}>{formData.unidad_medida}</option>
                    )}
                  </select>
                </div>
              </div>

              <div className="input-group">
                <label className="label">Categoria</label>
                <select
                  className="form-select"
                  required
                  value={formData.categoria}
                  onChange={(e) => setFormData({ ...formData, categoria: e.target.value })}
                >
                  {categorias.length > 0 ? (
                    categorias.map((categoria) => (
                      <option key={String(categoria.id)} value={String(categoria.id)}>{categoria.nombre}</option>
                    ))
                  ) : (
                    <option value="">Sin categorias disponibles</option>
                  )}
                </select>
              </div>

              <div className="form-actions">
                <button type="button" className="cancel-btn" onClick={() => setShowModal(false)}>
                  Cancelar
                </button>
                <button type="submit" className="primary-button" style={{ width: 'auto', padding: '0 24px', marginTop: 0 }}>
                  {isEditing ? 'Guardar Cambios' : 'Crear Producto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}