import React, { useState } from 'react';
import axios from 'axios';

const Login = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isRegister, setIsRegister] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login';
      const res = await axios.post(`http://localhost:5000${endpoint}`, { username, password });
      
      if (isRegister) {
        setIsRegister(false);
        setError('Registered! Please login now.');
      } else {
        localStorage.setItem('token', res.data.token);
        localStorage.setItem('user', JSON.stringify(res.data.user));
        window.location.href = '/';
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Something went wrong');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ background: '#f8f9ff', fontFamily: 'Inter, sans-serif' }}>
      <div className="w-full max-w-md bg-white rounded-xl p-8 sm:p-10 relative overflow-hidden" style={{ boxShadow: '0px 12px 32px rgba(15, 23, 42, 0.06)' }}>
        <div className="absolute top-0 right-0 w-32 h-32 rounded-full blur-3xl opacity-20 -mr-16 -mt-16 pointer-events-none" style={{ background: '#6df5e1' }}></div>
        
        <div className="text-center mb-10 relative z-10">
          <h1 className="text-3xl font-extrabold mb-2 tracking-tight" style={{ fontFamily: 'Manrope, sans-serif', color: '#3525cd' }}>
            ComplainTracker AI
          </h1>
          <p className="text-sm font-medium" style={{ color: '#464555' }}>
            {isRegister ? 'Create your customer account' : 'Log in to your dashboard'}
          </p>
        </div>

        {error && (
          <div className={`mb-4 p-3 rounded-lg text-sm font-medium ${error.includes('Registered') ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6 relative z-10">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: '#464555' }}>Username</label>
            <div className="relative">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-xl pointer-events-none" style={{ color: '#c7c4d8' }}>person</span>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter your username"
                required
                className="block w-full rounded-lg pl-10 pr-3 py-3 text-sm border-none"
                style={{ background: '#e5eeff', color: '#0b1c30' }}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: '#464555' }}>Password</label>
            <div className="relative">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-xl pointer-events-none" style={{ color: '#c7c4d8' }}>lock</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                required
                className="block w-full rounded-lg pl-10 pr-3 py-3 text-sm border-none"
                style={{ background: '#e5eeff', color: '#0b1c30' }}
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              className="w-full flex justify-center items-center py-3 px-4 rounded-md text-sm font-semibold text-white transition-all hover:opacity-90"
              style={{ background: 'linear-gradient(135deg, #3525cd 0%, #4f46e5 100%)' }}
            >
              {isRegister ? 'Register' : 'Login'}
              <span className="material-symbols-outlined ml-2 text-lg">arrow_forward</span>
            </button>
          </div>
        </form>

        <div className="mt-8 text-center relative z-10">
          <p className="text-xs" style={{ color: '#464555' }}>
            {isRegister ? 'Already have an account?' : 'Need a customer account?'}{' '}
            <button onClick={() => { setIsRegister(!isRegister); setError(''); }} className="font-medium hover:underline" style={{ color: '#3525cd' }}>
              {isRegister ? 'Login here' : 'Register here'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Login;
