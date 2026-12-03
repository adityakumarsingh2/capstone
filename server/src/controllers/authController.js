const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const User = require('../models/User');

const generateToken = (id) => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });

// POST /api/auth/register
const register = async (req, res, next) => {
  try {
    const { email, password, fullName } = req.body;
    if (!email || !password) return res.status(400).json({ success: false, message: 'Email and password are required' });
    if (password.length < 4) return res.status(400).json({ success: false, message: 'Password must be at least 4 characters' });

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) return res.status(409).json({ success: false, message: 'Email already registered' });

    const user = await User.create({ email, password, fullName, role: 'customer', authProvider: 'local' });
    const token = generateToken(user._id);

    res.status(201).json({ success: true, token, user: user.toSafeObject() });
  } catch (err) { next(err); }
};

// POST /api/auth/login
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ success: false, message: 'Email and password are required' });

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }
    if (!user.password) {
      return res.status(401).json({
        success: false,
        message: 'This account uses Google Sign-In. Please continue with Google.',
      });
    }
    if (!(await user.comparePassword(password))) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }
    if (user.isBlocked) {
      return res.status(403).json({ success: false, message: 'Your account has been blocked. Contact support.' });
    }

    const token = generateToken(user._id);
    res.json({ success: true, token, user: user.toSafeObject() });
  } catch (err) { next(err); }
};

// POST /api/auth/google
const googleAuth = async (req, res, next) => {
  try {
    const { credential } = req.body;
    if (!credential) {
      return res.status(400).json({ success: false, message: 'Google credential token is required' });
    }

    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId || !clientId.trim() || clientId === 'your_google_oauth_client_id') {
      return res.status(500).json({ success: false, message: 'Google OAuth is not configured on the server' });
    }

    let payload;
    try {
      const client = new OAuth2Client(clientId);
      const ticket = await client.verifyIdToken({
        idToken: credential,
        audience: clientId,
      });
      payload = ticket.getPayload();
    } catch {
      return res.status(401).json({ success: false, message: 'Invalid or expired Google credential' });
    }

    if (!payload || !payload.email || !payload.email_verified) {
      return res.status(400).json({ success: false, message: 'Google account email is not verified' });
    }

    const email = payload.email.toLowerCase();
    const googleId = payload.sub;
    const fullName = payload.name;
    const avatarUrl = payload.picture;

    let user = await User.findOne({ $or: [{ googleId }, { email }] });

    if (user) {
      if (user.isBlocked) {
        return res.status(403).json({ success: false, message: 'Your account has been blocked. Contact support.' });
      }

      let modified = false;
      if (!user.googleId) {
        user.googleId = googleId;
        modified = true;
      }
      const expectedProvider = user.password ? 'both' : 'google';
      if (user.authProvider !== expectedProvider) {
        user.authProvider = expectedProvider;
        modified = true;
      }
      if (!user.fullName && fullName) {
        user.fullName = fullName;
        modified = true;
      }
      if (!user.avatarUrl && avatarUrl) {
        user.avatarUrl = avatarUrl;
        modified = true;
      }
      if (modified) {
        await user.save();
      }
    } else {
      user = await User.create({
        email,
        googleId,
        authProvider: 'google',
        fullName: fullName || email.split('@')[0],
        avatarUrl,
        role: 'customer',
      });
    }

    const token = generateToken(user._id);
    res.json({ success: true, token, user: user.toSafeObject() });
  } catch (err) { next(err); }
};

// GET /api/auth/me
const getMe = async (req, res) => {
  res.json({ success: true, user: req.user.toSafeObject ? req.user.toSafeObject() : req.user });
};

// PUT /api/auth/change-password
const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!newPassword) return res.status(400).json({ success: false, message: 'New password is required' });
    if (newPassword.length < 4) return res.status(400).json({ success: false, message: 'New password must be at least 4 characters' });

    const user = await User.findById(req.user._id);
    if (user.password) {
      if (!currentPassword) return res.status(400).json({ success: false, message: 'Both current and new password are required' });
      if (!(await user.comparePassword(currentPassword))) {
        return res.status(401).json({ success: false, message: 'Current password is incorrect' });
      }
    }

    user.password = newPassword;
    user.authProvider = user.googleId ? 'both' : 'local';
    await user.save();
    res.json({ success: true, message: 'Password updated successfully', user: user.toSafeObject() });
  } catch (err) { next(err); }
};

module.exports = { register, login, googleAuth, getMe, changePassword };
