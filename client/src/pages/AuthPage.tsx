import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { GoogleLogin, CredentialResponse } from '@react-oauth/google';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/useAuth';
import { isGoogleAuthConfigured } from '@/App';
import { Sparkles, Eye, EyeOff, ArrowLeft, Wand2, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';

const emailSchema = z.string().email('Please enter a valid email address');
const passwordSchema = z.string().min(6, 'Password must be at least 6 characters');

const featureHighlights = [
  { icon: Sparkles, text: "AI-powered virtual try-on" },
  { icon: Wand2, text: "Personal AI stylist recommendations" },
  { icon: CheckCircle2, text: "98% size accuracy guarantee" },
];

const AuthPage = () => {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  const { signUp, signIn, signInWithGoogle, user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (user) navigate('/');
  }, [user, navigate]);

  const validateForm = () => {
    const newErrors: { email?: string; password?: string } = {};
    try { emailSchema.parse(email); } catch (e) {
      if (e instanceof z.ZodError) newErrors.email = e.errors[0].message;
    }
    try { passwordSchema.parse(password); } catch (e) {
      if (e instanceof z.ZodError) newErrors.password = e.errors[0].message;
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;
    setIsLoading(true);
    try {
      if (isSignUp) {
        const { error } = await signUp(email, password, fullName);
        if (error) {
          toast.error(error.message.includes('already registered')
            ? 'This email is already registered. Please sign in.'
            : error.message);
        } else {
          toast.success('Account created! Welcome to Fitkart.');
          navigate('/');
        }
      } else {
        const { error } = await signIn(email, password);
        if (error) {
          toast.error(error.message.includes('Invalid login')
            ? 'Invalid email or password. Please try again.'
            : error.message);
        } else {
          toast.success('Welcome back!');
          navigate('/');
        }
      }
    } catch {
      toast.error('An unexpected error occurred. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSuccess = async (credentialResponse: CredentialResponse) => {
    if (!credentialResponse.credential) {
      toast.error('Google did not return a credential. Please try again.');
      return;
    }

    setIsGoogleLoading(true);
    try {
      const { error } = await signInWithGoogle(credentialResponse.credential);
      if (error) {
        toast.error(error.message || 'Google sign-in failed');
      } else {
        toast.success(isSignUp ? 'Account ready! Welcome to Fitkart.' : 'Welcome back!');
        navigate('/');
      }
    } catch {
      toast.error('An unexpected error occurred during Google sign-in.');
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleGoogleError = () => {
    toast.error('Google sign-in was cancelled or failed. Please try again.');
  };

  return (
    <div className="min-h-screen flex">
      {/* ── Left: Form ── */}
      <div className="flex-1 flex flex-col justify-center px-6 md:px-14 lg:px-20 py-10 relative">
        {/* Faint background texture */}
        <div className="absolute inset-0 bg-gradient-subtle pointer-events-none" />
        <div className="absolute top-0 right-0 w-72 h-72 bg-accent/6 rounded-full blur-[80px] pointer-events-none" />

        <div className="relative z-10 max-w-sm w-full mx-auto lg:mx-0">
          {/* Back link */}
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-10 group"
          >
            <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-1" />
            Back to home
          </Link>

          {/* Logo */}
          <Link to="/" className="inline-flex items-center gap-2 mb-9">
            <Sparkles className="h-6 w-6 text-accent" />
            <span className="font-display text-2xl font-semibold">
              Fit<span className="text-accent">kart</span>
            </span>
          </Link>

          {/* Heading */}
          <div className="mb-8">
            <h1 className="font-display text-3xl md:text-4xl font-medium mb-2">
              {isSignUp ? 'Create an account' : 'Welcome back'}
            </h1>
            <p className="text-muted-foreground text-sm leading-relaxed">
              {isSignUp
                ? 'Start your personalized fashion journey with AI-powered styling.'
                : 'Sign in to access your wardrobe and AI recommendations.'}
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-5">
            {isSignUp && (
              <div className="space-y-1.5">
                <Label htmlFor="fullName" className="text-xs font-semibold uppercase tracking-wide">Full Name</Label>
                <Input
                  id="fullName"
                  type="text"
                  placeholder="Your full name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="h-11 rounded-xl border-border/80 focus:border-accent/60 transition-colors"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-xs font-semibold uppercase tracking-wide">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setErrors(p => ({ ...p, email: undefined })); }}
                className={`h-11 rounded-xl border-border/80 focus:border-accent/60 transition-colors ${errors.email ? 'border-destructive' : ''}`}
              />
              {errors.email && <p className="text-xs text-destructive">{errors.email}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-xs font-semibold uppercase tracking-wide">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder={isSignUp ? 'Min 6 characters' : 'Your password'}
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setErrors(p => ({ ...p, password: undefined })); }}
                  className={`h-11 pr-10 rounded-xl border-border/80 focus:border-accent/60 transition-colors ${errors.password ? 'border-destructive' : ''}`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && <p className="text-xs text-destructive">{errors.password}</p>}
            </div>

            <Button
              type="submit"
              variant="gold"
              className="w-full h-11 text-sm font-semibold rounded-xl shadow-gold/30 mt-2"
              disabled={isLoading || isGoogleLoading}
            >
              {isLoading ? (
                <span className="flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-accent-foreground/30 border-t-accent-foreground rounded-full animate-spin" />
                  Please wait...
                </span>
              ) : isSignUp ? 'Create Account' : 'Sign In'}
            </Button>
          </form>

          {/* Divider */}
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-border/70" />
            </div>
            <div className="relative flex justify-center text-xs uppercase tracking-wider">
              <span className="bg-background px-3 text-muted-foreground">Or continue with</span>
            </div>
          </div>

          {/* Google Auth */}
          <div className="flex justify-center">
            {isGoogleAuthConfigured ? (
              <div className={isGoogleLoading ? 'pointer-events-none opacity-60' : 'w-full flex justify-center'}>
                <GoogleLogin
                  onSuccess={handleGoogleSuccess}
                  onError={handleGoogleError}
                  text={isSignUp ? 'signup_with' : 'signin_with'}
                  shape="rectangular"
                  theme="outline"
                  size="large"
                  width="384"
                />
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                className="w-full h-11 rounded-xl border-border/80 gap-2.5 text-sm font-medium"
                onClick={() =>
                  toast.info('Configure VITE_GOOGLE_CLIENT_ID in client/.env to enable Google Sign-In.')
                }
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                {isSignUp ? 'Sign up with Google' : 'Sign in with Google'}
              </Button>
            )}
          </div>

          {/* Toggle */}
          <p className="mt-7 text-center text-sm text-muted-foreground">
            {isSignUp ? 'Already have an account?' : "Don't have an account?"}{' '}
            <button
              onClick={() => { setIsSignUp(!isSignUp); setErrors({}); }}
              className="text-accent hover:text-accent/80 font-semibold transition-colors"
            >
              {isSignUp ? 'Sign In' : 'Sign Up'}
            </button>
          </p>
        </div>
      </div>

      {/* ── Right: Visual panel ── */}
      <div className="hidden lg:block flex-1 relative overflow-hidden">
        <img
          src="https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=1000&auto=format&fit=crop"
          alt="Fashion"
          className="w-full h-full object-cover"
        />
        {/* Gradient overlays */}
        <div className="absolute inset-0 bg-gradient-to-br from-primary/70 via-primary/40 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-primary/80 via-transparent to-transparent" />

        {/* Content */}
        <div className="absolute inset-0 flex flex-col justify-end p-14">
          <Link to="/" className="inline-flex items-center gap-2 mb-auto mt-10">
            <Sparkles className="h-5 w-5 text-accent" />
            <span className="font-display text-xl font-semibold text-white">
              Fit<span className="text-accent">kart</span>
            </span>
          </Link>

          <div>
            <h2 className="font-display text-3xl md:text-4xl font-medium text-white mb-4 leading-snug">
              Your Perfect Fit,
              <br />
              <span className="italic text-accent">Powered by AI</span>
            </h2>
            <p className="text-white/70 text-sm leading-relaxed mb-8 max-w-xs">
              Upload your photo and instantly see how any outfit looks on you. No more guessing sizes or surprise returns.
            </p>

            <div className="space-y-3">
              {featureHighlights.map(({ icon: Icon, text }) => (
                <div key={text} className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-lg bg-accent/20 border border-accent/30 flex items-center justify-center shrink-0">
                    <Icon className="w-3.5 h-3.5 text-accent" />
                  </div>
                  <span className="text-sm text-white/80 font-medium">{text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AuthPage;
