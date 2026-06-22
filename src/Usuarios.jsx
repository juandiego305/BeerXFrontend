import { useState, useEffect } from 'react';
import { Users, Plus, Edit2, Trash2, CheckCircle, X, Shield } from 'lucide-react';

export default function Usuarios() {
  const [usuarios, setUsuarios] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Estados para el Modal (Formulario emergente)
  const [showModal, setShowModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  
  // El estado inicial coincide exactamente con los campos de tu UsuarioSerializer
  const [formData, setFormData] = useState({
    id: null,
    first_name: '',
    last_name: '',
    username: '',
    email: '',
    password: '',
    rol: '2' // 1: Administrador, 2: Empleado/Empleado
  });

  useEffect(() => {
    fetchUsuarios();
  }, []);

  // ==========================================
  // 1. GET: LISTAR USUARIOS
  // Endpoint: /usuarios/api/
  // ==========================================
  const fetchUsuarios = async () => {
    try {
      const token = localStorage.getItem('access_token');
      const response = await fetch('https://beerx.onrender.com/usuarios/api/', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      if (response.ok) {
        const data = await response.json();
        setUsuarios(data);
      }
    } catch (error) {
      console.error("Error cargando usuarios", error);
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // 2. POST / PATCH: CREAR O EDITAR USUARIO
  // Endpoints: /usuarios/register/ (POST) o /usuarios/api/<id>/ (PATCH)
  // ==========================================
  const handleSubmit = async (e) => {
    e.preventDefault();
    const token = localStorage.getItem('access_token');
    
    // Si estamos editando, apuntamos a la URL del PATCH. Si es nuevo, al POST de registro.
    const url = isEditing 
      ? `https://beerx.onrender.com/usuarios/api/${formData.id}/`
      : 'https://beerx.onrender.com/usuarios/register/';
      
    const method = isEditing ? 'PATCH' : 'POST';

    const payload = {
      first_name: formData.first_name,
      last_name: formData.last_name,
      username: formData.username,
      email: formData.email,
      rol: formData.rol
    };

    // Solo enviamos la contraseña si se está creando un usuario nuevo o si el admin la sobrescribió
    if (!isEditing || formData.password.trim() !== '') {
      payload.password = formData.password;
    }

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
        alert(isEditing ? 'Usuario actualizado con éxito' : 'Nuevo usuario registrado con éxito');
        setShowModal(false);
        fetchUsuarios(); // Recargamos la tabla para ver los cambios
      } else {
        const errorData = await response.json();
        alert(`Error al guardar:\n${JSON.stringify(errorData, null, 2)}`);
      }
    } catch (error) {
      alert('Error de conexión con el servidor.');
    }
  };

  // ==========================================
  // 3. PATCH: ACTIVAR / DESACTIVAR USUARIO
  // Endpoint: /usuarios/api/<id>/
  // ==========================================
  const handleToggleStatus = async (usuario) => {
    const token = localStorage.getItem('access_token');
    
    try {
      // Enviamos un PATCH solo cambiando el valor de is_active al contrario de lo que tenga
      const response = await fetch(`https://beerx.onrender.com/usuarios/api/${usuario.id}/`, {
        method: 'PATCH',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}` 
        },
        body: JSON.stringify({ is_active: !usuario.is_active })
      });

      if (response.ok) {
        fetchUsuarios(); 
      } else {
        alert('Hubo un error al cambiar el estado del usuario.');
      }
    } catch (error) {
      alert('Error de conexión con el servidor.');
    }
  };

  // ==========================================
  // MANEJO DE LA VENTANA EMERGENTE (MODAL)
  // ==========================================
  const openCreateModal = () => {
    setFormData({ id: null, first_name: '', last_name: '', username: '', email: '', password: '', rol: '2' });
    setIsEditing(false);
    setShowModal(true);
  };

  const openEditModal = (user) => {
    setFormData({ 
      id: user.id, 
      first_name: user.first_name || '', 
      last_name: user.last_name || '', 
      username: user.username || '', 
      email: user.email || '', 
      password: '', // Por seguridad la dejamos en blanco al editar
      rol: user.rol || '2' 
    });
    setIsEditing(true);
    setShowModal(true);
  };

  return (
    <div>
      <div className="view-header">
        <div>
          <h1>Gestión de Usuarios</h1>
          <p>Administra administradores y Empleados del sistema</p>
        </div>
        
        <button className="primary-button" onClick={openCreateModal} style={{ width: 'auto', padding: '0 20px', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Plus size={18} /> Registrar Usuario
        </button>
      </div>

      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Username</th>
              <th>Nombre Completo</th>
              <th>Email</th>
              <th>Rol</th>
              <th>Estado</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="7" style={{ textAlign: 'center' }}>Cargando usuarios...</td></tr>
            ) : usuarios.length > 0 ? (
              usuarios.map((user) => (
                <tr key={user.id}>
                  <td>#{user.id}</td>
                  <td style={{ fontWeight: '600' }}>@{user.username}</td>
                  <td>{user.first_name} {user.last_name}</td>
                  <td style={{ color: '#6B7280' }}>{user.email}</td>
                  <td>
                    {user.rol === 1 || user.rol === '1' ? (
                      <span style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#D97706', fontWeight: '600', fontSize: '12px' }}>
                        <Shield size={14} /> Admin
                      </span>
                    ) : (
                      <span style={{ color: '#4B5563', fontSize: '12px' }}>Empleado</span>
                    )}
                  </td>
                  <td>
                    <span className={`status-badge ${user.is_active ? 'status-active' : 'status-inactive'}`}>
                      {user.is_active ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td className="actions-cell">
                    <button className="action-btn btn-edit" title="Editar" onClick={() => openEditModal(user)}>
                      <Edit2 size={16} />
                    </button>
                    {user.is_active ? (
                      <button className="action-btn btn-danger" title="Desactivar" onClick={() => handleToggleStatus(user)}>
                        <Trash2 size={16} />
                      </button>
                    ) : (
                      <button className="action-btn btn-success" title="Reactivar" onClick={() => handleToggleStatus(user)}>
                        <CheckCircle size={16} />
                      </button>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr><td colSpan="7" style={{ textAlign: 'center' }}>No se encontraron usuarios.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '600px' }}>
            <div className="modal-header">
              <h2>{isEditing ? 'Editar Usuario' : 'Registrar Nuevo Usuario'}</h2>
              <button className="close-btn" onClick={() => setShowModal(false)}>
                <X size={20} />
              </button>
            </div>
            
            <form onSubmit={handleSubmit}>
              <div className="row">
                <div className="input-group">
                  <label className="label">Nombre</label>
                  <input type="text" className="input" placeholder="Ej: Juan Diego" required value={formData.first_name} onChange={(e) => setFormData({...formData, first_name: e.target.value})} />
                </div>
                <div className="input-group">
                  <label className="label">Apellido</label>
                  <input type="text" className="input" placeholder="Ej: Contreras" required value={formData.last_name} onChange={(e) => setFormData({...formData, last_name: e.target.value})} />
                </div>
              </div>

              <div className="row">
                <div className="input-group">
                  <label className="label">Usuario (Username)</label>
                  <input type="text" className="input" placeholder="Ej: juancho" required value={formData.username} onChange={(e) => setFormData({...formData, username: e.target.value})} />
                </div>
                <div className="input-group">
                  <label className="label">Rol en el sistema</label>
                  <select className="form-select" value={formData.rol} onChange={(e) => setFormData({...formData, rol: e.target.value})} style={{ marginBottom: '0' }}>
                    <option value="1">Administrador</option>
                    <option value="2">Empleado / Normal</option>
                  </select>
                </div>
              </div>

              <div className="row">
                <div className="input-group">
                  <label className="label">Correo Electrónico</label>
                  <input type="email" className="input" placeholder="Ej: tu@email.com" required value={formData.email} onChange={(e) => setFormData({...formData, email: e.target.value})} />
                </div>
                <div className="input-group">
                  <label className="label">{isEditing ? 'Nueva Contraseña (Opcional)' : 'Contraseña'}</label>
                  <input type="password" className="input" placeholder="Mínimo 6 caracteres" minLength="6" required={!isEditing} value={formData.password} onChange={(e) => setFormData({...formData, password: e.target.value})} />
                </div>
              </div>

              <div className="form-actions">
                <button type="button" className="cancel-btn" onClick={() => setShowModal(false)}>Cancelar</button>
                <button type="submit" className="primary-button" style={{ width: 'auto', padding: '0 24px', marginTop: 0 }}>
                  {isEditing ? 'Guardar Cambios' : 'Crear Usuario'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}