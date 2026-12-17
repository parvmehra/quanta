import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Lock, User, ArrowRight, Eye, EyeOff, CheckCircle2, RefreshCw, KeyRound, AlertCircle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useNotification } from '../contexts/NotificationContext';
import './login.css';

const Signup = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyCode, setVerifyCode] = useState('');
  const [devCode, setDevCode] = useState(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  const navigate = useNavigate();
  const { signup, verifyEmail, resendVerification } = useAuth();
  const { addNotification } = useNotification();

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (!/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
      setError('Password must contain at least one uppercase letter and one number.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);

    try {
      const res = await signup(name, email, password);
      if (res.requiresVerification) {
        setIsVerifying(true);
        if (res.debugCode) setDevCode(res.debugCode);
        addNotification('Verification Code Sent', 'Check your inbox for your 6-digit activation code.', 'info');
        startCooldown();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed. Please try again.');
      addNotification('Error', err.response?.data?.message || 'Registration failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifySubmit = async (e) => {
    e.preventDefault();
    if (!verifyCode || verifyCode.trim().length !== 6) {
      setError('Please enter the 6-digit verification code.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      await verifyEmail(email.trim(), verifyCode.trim());
      addNotification('Welcome to Quanta!', 'Your account has been verified successfully.', 'success');
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid or expired verification code.');
      addNotification('Verification Failed', err.response?.data?.message || 'Invalid code', 'error');
    } finally {
      setLoading(false);
    }
  };

  const startCooldown = () => {
    setResendCooldown(60);
    const interval = setInterval(() => {
      setResendCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleResend = async () => {
    if (resendCooldown > 0) return;
    setLoading(true);
    try {
      const res = await resendVerification(email.trim());
      if (res.debugCode) setDevCode(res.debugCode);
      addNotification('Code Resent', 'A fresh code has been sent to your email address.', 'info');
      startCooldown();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to resend code');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-background-effects">
        <div className="auth-glow"></div>
        <div className="auth-grid"></div>
      </div>

      <div className="auth-card animate-fade-in">
        {!isVerifying ? (
          <>
            <div className="auth-header">
              <h1>Create Account</h1>
              <p>Sign up to track real-time stocks, execute simulated trades, and analyze portfolios.</p>
            </div>

            {error && <div className="auth-error">{error}</div>}

            <form className="auth-form" onSubmit={handleRegisterSubmit}>
              <div className="auth-input-group">
                <User className="auth-icon" size={20} />
                <input
                  type="text"
                  placeholder="Full Name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="auth-input-group">
                <Mail className="auth-icon" size={20} />
                <input
                  type="email"
                  placeholder="Email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div className="auth-input-group">
                <Lock className="auth-icon" size={20} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Password"
                  aria-label="Password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="auth-icon-btn"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
              <p className="auth-hint">At least 8 characters, with one uppercase letter and one number.</p>

              <div className="auth-input-group">
                <Lock className="auth-icon" size={20} />
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  placeholder="Confirm Password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="auth-icon-btn"
                  aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                >
                  {showConfirmPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>

              <button type="submit" className="btn btn-primary auth-submit" disabled={loading}>
                {loading ? 'Creating Account...' : 'Sign Up'} <ArrowRight size={18} />
              </button>
            </form>


            <p className="auth-footer">
              Already have an account? <Link to="/login" className="auth-link">Sign in</Link>
            </p>
          </>
        ) : (
          <div className="verify-view animate-fade-in">
            <div className="auth-header">
              <div className="verify-badge-icon">
                <Mail size={26} color="#22c55e" />
              </div>
              <h1>Verify your email</h1>
              <p>
                We sent a 6-digit confirmation code to:
                <br />
                <strong style={{ color: '#ffffff' }}>{email}</strong>
                <br />
                If it isn’t in your inbox, check spam or request a new code below.
              </p>
            </div>

            {devCode && (
              <div className="dev-code-alert">
                <KeyRound size={16} />
                <span>Sandbox Verification Code: <strong>{devCode}</strong></span>
              </div>
            )}

            {error && <div className="auth-error">{error}</div>}

            <form className="auth-form" onSubmit={handleVerifySubmit}>
              <div className="auth-input-group">
                <input
                  type="text"
                  maxLength={6}
                  placeholder="• • • • • •"
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, ''))}
                  className="auth-code-input"
                  autoFocus
                  required
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary auth-submit"
                disabled={loading || verifyCode.length !== 6}
              >
                {loading ? 'Verifying...' : 'Verify & Continue'} <CheckCircle2 size={18} />
              </button>
            </form>

            <div className="verify-resend-row">
              <button
                type="button"
                className="resend-link"
                onClick={handleResend}
                disabled={resendCooldown > 0 || loading}
              >
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : 'Resend verification code'}
              </button>
            </div>

            <p className="auth-footer">
              Entered wrong email?{' '}
              <button
                type="button"
                className="auth-link-btn"
                onClick={() => { setIsVerifying(false); setError(''); }}
              >
                Change details
              </button>
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default Signup;



