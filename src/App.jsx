import { useState } from 'react';
import { Beer, UserPlus, ArrowLeft } from 'lucide-react';
import Dashboard from './Dashboard'; 
import './App.css';

function App() {
  const [vistaActual, setVistaActual] = useState(() => {
    return localStorage.getItem('access_token') ? 'dashboard' : 'login';
  }); 
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [regNombre, setRegNombre] = useState('');
  const [regApellido, setRegApellido] = useState('');
  const [regUsuario, setRegUsuario] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');

  const loginEsAdmin = loginEmail.toLowerCase().includes('admin');
  const loginTitulo = loginEsAdmin ? 'Panel de Inventario' : 'Tienda en Linea';
  const loginSubtitulo = loginEsAdmin
    ? 'Acceso de administracion BeerX'
    : 'Compra tus bebidas favoritas en BeerX';

  const handleLogin = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const response = await fetch('https://beerx.onrender.com/api/login/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });

      const data = await response.json();

      if (response.ok) {
        localStorage.setItem('access_token', data.access);
        localStorage.setItem('refresh_token', data.refresh);
        let rolAsignado = data.rol;

        if (!rolAsignado) {
          rolAsignado = loginEmail.toLowerCase().includes('admin') ? '1' : '2';
        }

        localStorage.setItem('rol', String(rolAsignado));
        setVistaActual('dashboard');
      } else {
        setError('Email o contraseña incorrectos.');
      }
    } catch (err) {
      setError('Error de conexión con el servidor.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegistro = async (e) => {
    e.preventDefault();
    setError(null);

    if (regPassword !== regConfirmPassword) {
      setError('Las contraseñas no coinciden. Verifícalas.');
      return;
    }

    setLoading(true);

    try {
      const response = await fetch('https://beerx.onrender.com/usuarios/register/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          first_name: regNombre,
          last_name: regApellido,
          username: regUsuario,
          email: regEmail,
          password: regPassword,
          rol: 2 
        }),
      });

      if (response.ok) {
        alert('¡Cuenta creada con éxito! Ahora puedes iniciar sesión.');
        setVistaActual('login');
        setRegPassword('');
        setRegConfirmPassword('');
      } else {
        const errData = await response.json();
        setError(JSON.stringify(errData) || 'Hubo un error al registrar.');
      }
    } catch (err) {
      setError('Error de conexión con el servidor.');
    } finally {
      setLoading(false);
    }
  };

  if (vistaActual === 'dashboard') {
    return (
      <Dashboard 
        onLogout={() => {
          localStorage.removeItem('access_token');
          localStorage.removeItem('refresh_token');
          localStorage.removeItem('rol');
          setVistaActual('login');
        }} 
      />
    );
  }

  return (
    <div className="container">
      <div className="card">
        <div className="logo-container">
          <Beer size={32} color="#FFF" />
        </div>
        <h1 className="title">{vistaActual === 'login' ? loginTitulo : 'Crear Cuenta'}</h1>
        <p className="subtitle">{vistaActual === 'login' ? loginSubtitulo : 'Regístrate en BeerX'}</p>

        {error && (
          <div style={{ color: '#ef4444', fontSize: '13px', marginBottom: '15px', textAlign: 'center', backgroundColor: '#fee2e2', padding: '8px', borderRadius: '6px', width: '100%' }}>
            {error}
          </div>
        )}

        {vistaActual === 'login' && (
          <form onSubmit={handleLogin} className="form-container">
            <div className="input-group">
              <label className="label">Email</label>
              <input type="email" className="input" placeholder="tu@email.com" required value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} />
            </div>
            <div className="input-group">
              <label className="label">Contraseña</label>
              <input type="password" className="input" placeholder="Ingresa tu contraseña" required value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} />
            </div>
            <button type="submit" className="primary-button" disabled={loading} style={{ opacity: loading ? 0.7 : 1 }}>
              {loading
                ? (loginEsAdmin ? 'Entrando como Admin...' : 'Entrando como Empleado...')
                : (loginEsAdmin ? 'Entrar como Admin' : 'Entrar como Empleado')}
            </button>
            <div className="divider"></div>
            <button type="button" className="secondary-button" onClick={() => { setVistaActual('registro'); setError(null); }}>
              <UserPlus size={16} color="#666" style={{ marginRight: '8px' }} />
              Crear cuenta nueva
            </button>
            <p className="footer-text">Ingresa con tu email y contraseña registrados en el sistema.</p>
          </form>
        )}

        {vistaActual === 'registro' && (
          <form onSubmit={handleRegistro} className="form-container">
            <div className="row">
              <div className="input-group">
                <label className="label">Nombre</label>
                <input type="text" className="input" placeholder="Juan" required value={regNombre} onChange={(e) => setRegNombre(e.target.value)} />
              </div>
              <div className="input-group">
                <label className="label">Apellido</label>
                <input type="text" className="input" placeholder="Perez" required value={regApellido} onChange={(e) => setRegApellido(e.target.value)} />
              </div>
            </div>
            <div className="input-group">
              <label className="label">Usuario</label>
              <input type="text" className="input" placeholder="juanperez" required value={regUsuario} onChange={(e) => setRegUsuario(e.target.value)} />
            </div>
            <div className="input-group">
              <label className="label">Email</label>
              <input type="email" className="input" placeholder="tu@email.com" required value={regEmail} onChange={(e) => setRegEmail(e.target.value)} />
            </div>
            <div className="input-group">
              <label className="label">Contraseña</label>
              <input type="password" className="input" placeholder="Mínimo 6 caracteres" required minLength="6" value={regPassword} onChange={(e) => setRegPassword(e.target.value)} />
            </div>
            <div className="input-group">
              <label className="label">Confirmar Contraseña</label>
              <input type="password" className="input" placeholder="Repite tu contraseña" required minLength="6" value={regConfirmPassword} onChange={(e) => setRegConfirmPassword(e.target.value)} />
            </div>
            <button type="submit" className="primary-button" disabled={loading} style={{ opacity: loading ? 0.7 : 1 }}>
              {loading ? 'Creando...' : 'Crear Cuenta'}
            </button>
            <div className="divider" style={{ margin: '15px 0' }}></div>
            <button type="button" className="text-link" onClick={() => { setVistaActual('login'); setError(null); }}>
              <ArrowLeft size={14} style={{ marginRight: '6px' }} />
              Ya tengo cuenta, iniciar sesión
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default App;