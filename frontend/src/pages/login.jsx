import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Mail, Lock, ArrowRight, Eye, EyeOff, CheckCircle2, RefreshCw, KeyRound, ArrowLeft } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useNotification } from '../contexts/NotificationContext';
import axiosInstance from '../utils/axiosInstance';
import './login.css';

const Login = () => {
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState(searchParams.get('email') || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const [isVerifying, setIsVerifying] = useState(!!searchParams.get('verifyToken'));
  const [verifyCode, setVerifyCode] = useState(searchParams.get('verifyToken') || '');
  const [devVerifyCode, setDevVerifyCode] = useState(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  const [isLoginOtp, setIsLoginOtp] = useState(false);
  const [loginOtpCode, setLoginOtpCode] = useState('');
  const [devLoginOtp, setDevLoginOtp] = useState(null);
  const [loginOtpCooldown, setLoginOtpCooldown] = useState(0);

  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [forgotStep, setForgotStep] = useState(1);
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [devResetCode, setDevResetCode] = useState(null);

  const navigate = useNavigate();
  const { login, verifyLoginOtp, resendLoginOtp, verifyEmail, resendVerification } = useAuth();
  const { addNotification } = useNotification();

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email || !password) {
      setError('Email and password are required.');
      return;
    }

    setLoading(true);

    try {
      const res = await login(email.trim(), password);
      if (res?.requiresOtp) {
        setIsLoginOtp(true);
        if (res.debugCode) {
          setDevLoginOtp(res.debugCode);
        }
        addNotification('OTP Dispatched', 'A 6-digit security code was sent to your email.', 'info');
        startLoginOtpCooldown();
        return;
      }
      addNotification('Success', 'Welcome back to Quanta', 'success');
      navigate('/dashboard');
    } catch (err) {
      const data = err.response?.data;
      if (data?.requiresVerification) {
        setIsVerifying(true);
        if (data.debugCode) {
          setDevVerifyCode(data.debugCode);
          setVerifyCode(data.debugCode);
        }
        setError('Your email is not verified yet. Please enter the verification code sent to your inbox.');
        startCooldown();
      } else {
        setError(data?.message || 'Invalid email or password.');
        addNotification('Authentication Failed', 'Invalid credentials', 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLoginOtpSubmit = async (e) => {
    e.preventDefault();
    if (!loginOtpCode || loginOtpCode.trim().length !== 6) {
      setError('Please enter the 6-digit verification code sent to your email.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      await verifyLoginOtp(email.trim(), loginOtpCode.trim());
      addNotification('Authenticated', 'Login successful! Security alert dispatched to your email.', 'success');
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid or expired verification code.');
    } finally {
      setLoading(false);
    }
  };

  const startLoginOtpCooldown = () => {
    setLoginOtpCooldown(60);
    const interval = setInterval(() => {
      setLoginOtpCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleResendLoginOtp = async () => {
    if (loginOtpCooldown > 0) return;
    setLoading(true);
    setError('');
    try {
      const res = await resendLoginOtp(email.trim());
      if (res?.debugCode) setDevLoginOtp(res.debugCode);
      addNotification('New Code Sent', 'A fresh 6-digit login code has been dispatched.', 'info');
      startLoginOtpCooldown();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to resend login code.');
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
      addNotification('Email Verified', 'Your account is now active!', 'success');
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid or expired verification code.');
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
      await resendVerification(email.trim());
      addNotification('Code Resent', 'A fresh code has been sent to your email.', 'info');
      startCooldown();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to resend code');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPasswordSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await axiosInstance.post('/api/auth/forgot-password', { email: email.trim() });
      if (res.data.debugCode) setDevResetCode(res.data.debugCode);
      setForgotStep(2);
      addNotification('Reset Code Sent', 'Check your inbox for your password recovery code.', 'info');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to request password reset');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await axiosInstance.post('/api/auth/reset-password', {
        email: email.trim(),
        token: resetCode.trim(),
        newPassword,
      });
      addNotification('Password Updated', 'You can now sign in with your new password.', 'success');
      setIsForgotPassword(false);
      setForgotStep(1);
      setPassword('');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to reset password');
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
        {!isVerifying && !isForgotPassword && !isLoginOtp && (
          <>
            <div className="auth-header">
              <h1>Welcome Back</h1>
              <p>Enter your credentials to access your global portfolio.</p>
            </div>

            {error && <div className="auth-error">{error}</div>}

            <form className="auth-form" onSubmit={handleLoginSubmit}>
              <div className="auth-input-group">
                <Mail className="auth-icon" size={20} />
                <input
                  type="email"
                  placeholder="Email address"
                  aria-label="Email address"
                  autoComplete="email"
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
                  autoComplete="current-password"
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

              <div className="auth-forgot-row">
                <button
                  type="button"
                  className="forgot-password-link"
                  onClick={() => { setIsForgotPassword(true); setError(''); }}
                >
                  Forgot password?
                </button>
              </div>

              <button type="submit" className="btn btn-primary auth-submit" disabled={loading}>
                {loading ? 'Signing in…' : 'Sign In'} <ArrowRight size={18} />
              </button>
            </form>


            <p className="auth-footer">
              Don't have an account? <Link to="/signup" className="auth-link">Sign up</Link>
            </p>
          </>
        )}

        {isLoginOtp && !isVerifying && !isForgotPassword && (
          <div className="verify-view animate-fade-in">
            <div className="auth-header">
              <div className="verify-badge-icon">
                <KeyRound size={26} color="#22c55e" />
              </div>
              <h1>Two-Step Verification</h1>
              <p>
                Enter the 6-digit login security code sent to:
                <br />
                <strong style={{ color: '#ffffff' }}>{email}</strong>
                <br />
                If it isn’t in your inbox, check spam or request another code below.
              </p>
            </div>

            {devLoginOtp && (
              <div
                className="dev-code-alert"
                onClick={() => setLoginOtpCode(devLoginOtp)}
                style={{ cursor: 'pointer' }}
              >
                <KeyRound size={16} />
                <span>Dev Code: <strong>{devLoginOtp}</strong> (Click to autofill)</span>
              </div>
            )}

            {error && <div className="auth-error">{error}</div>}

            <form className="auth-form" onSubmit={handleLoginOtpSubmit}>
              <div className="auth-input-group">
                <input
                  type="text"
                  maxLength={6}
                  placeholder="• • • • • •"
                  value={loginOtpCode}
                  onChange={(e) => setLoginOtpCode(e.target.value.replace(/\D/g, ''))}
                  className="auth-code-input"
                  autoFocus
                  required
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary auth-submit"
                disabled={loading || loginOtpCode.length !== 6}
              >
                {loading ? 'Verifying...' : 'Verify & Sign In'} <CheckCircle2 size={18} />
              </button>
            </form>

            <div className="verify-resend-row">
              <button
                type="button"
                className="resend-link"
                onClick={handleResendLoginOtp}
                disabled={loginOtpCooldown > 0 || loading}
              >
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                {loginOtpCooldown > 0 ? `Resend code in ${loginOtpCooldown}s` : 'Resend login code'}
              </button>
            </div>

            <p className="auth-footer">
              <button
                type="button"
                className="auth-link-btn"
                onClick={() => {
                  setIsLoginOtp(false);
                  setError('');
                  setLoginOtpCode('');
                }}
              >
                <ArrowLeft size={14} /> Back to Sign In
              </button>
            </p>
          </div>
        )}

        {isVerifying && (
          <div className="verify-view animate-fade-in">
            <div className="auth-header">
              <div className="verify-badge-icon">
                <Mail size={26} color="#22c55e" />
              </div>
              <h1>Verify your email</h1>
              <p>
                Enter the 6-digit confirmation code sent to:
                <br />
                <strong style={{ color: '#ffffff' }}>{email}</strong>
                <br />
                If it isn’t in your inbox, check spam or request another code below.
              </p>
            </div>

            {devVerifyCode && (
              <div className="dev-code-alert" onClick={() => setVerifyCode(devVerifyCode)} style={{ cursor: 'pointer' }}>
                <KeyRound size={16} />
                <span>Verification Code: <strong>{devVerifyCode}</strong> (Click to autofill)</span>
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
                {loading ? 'Verifying...' : 'Verify & Sign In'} <CheckCircle2 size={18} />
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
              <button
                type="button"
                className="auth-link-btn"
                onClick={() => { setIsVerifying(false); setError(''); }}
              >
                <ArrowLeft size={14} /> Back to sign in
              </button>
            </p>
          </div>
        )}

        {isForgotPassword && (
          <div className="forgot-view animate-fade-in">
            <div className="auth-header">
              <h1>Password Recovery</h1>
              <p>
                {forgotStep === 1
                  ? 'Enter your registered email address to receive a recovery authorization code.'
                  : `Enter the 6-digit recovery code sent to ${email} and set your new password.`}
              </p>
            </div>

            {devResetCode && (
              <div className="dev-code-alert">
                <KeyRound size={16} />
                <span>Sandbox Recovery Code: <strong>{devResetCode}</strong></span>
              </div>
            )}

            {error && <div className="auth-error">{error}</div>}

            {forgotStep === 1 ? (
              <form className="auth-form" onSubmit={handleForgotPasswordSubmit}>
                <div className="auth-input-group">
                  <Mail className="auth-icon" size={20} />
                  <input
                    type="email"
                    placeholder="Registered email address"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>

                <button type="submit" className="btn btn-primary auth-submit" disabled={loading}>
                  {loading ? 'Sending Code...' : 'Send Recovery Code'} <ArrowRight size={18} />
                </button>
              </form>
            ) : (
              <form className="auth-form" onSubmit={handleResetPasswordSubmit}>
                <div className="auth-input-group">
                  <input
                    type="text"
                    maxLength={6}
                    placeholder="6-digit Recovery Code"
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value.replace(/\D/g, ''))}
                    className="auth-code-input"
                    required
                  />
                </div>

                <div className="auth-input-group">
                  <Lock className="auth-icon" size={20} />
                  <input
                    type="password"
                    placeholder="New Password (min 8 chars, 1 uppercase, 1 number)"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                  />
                </div>

                <button type="submit" className="btn btn-primary auth-submit" disabled={loading}>
                  {loading ? 'Updating Password...' : 'Save New Password'} <CheckCircle2 size={18} />
                </button>
              </form>
            )}

            <p className="auth-footer">
              <button
                type="button"
                className="auth-link-btn"
                onClick={() => { setIsForgotPassword(false); setForgotStep(1); setError(''); }}
              >
                <ArrowLeft size={14} /> Back to sign in
              </button>
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default Login;



