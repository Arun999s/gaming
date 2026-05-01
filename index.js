const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const dotenv = require('dotenv');
const cors = require('cors');
const { body, validationResult } = require('express-validator');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-this';

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// In-memory database (replace with real database in production)
const users = [];
const games = [];
const orders = [];
let nextGameId = 1;
let nextOrderId = 1;

// Sample game data
const initializeGames = () => {
  const sampleGames = [
    { id: nextGameId++, name: "Cyberpunk 2077", price: 59.99, genre: "RPG", platform: ["PC", "PS5", "Xbox"], stock: 100, description: "Open-world action RPG set in a futuristic dystopia" },
    { id: nextGameId++, name: "FIFA 24", price: 69.99, genre: "Sports", platform: ["PC", "PS5", "Xbox", "Switch"], stock: 150, description: "The world's most popular football simulation game" },
    { id: nextGameId++, name: "Call of Duty: Modern Warfare III", price: 69.99, genre: "FPS", platform: ["PC", "PS5", "Xbox"], stock: 200, description: "Intense first-person shooter action" },
    { id: nextGameId++, name: "Elden Ring", price: 59.99, genre: "Action RPG", platform: ["PC", "PS5", "Xbox"], stock: 80, description: "Challenging fantasy action RPG" },
    { id: nextGameId++, name: "The Legend of Zelda: Tears of the Kingdom", price: 69.99, genre: "Adventure", platform: ["Switch"], stock: 120, description: "Epic adventure in the vast world of Hyrule" },
    { id: nextGameId++, name: "Minecraft", price: 29.99, genre: "Sandbox", platform: ["PC", "PS5", "Xbox", "Switch", "Mobile"], stock: 500, description: "Build, explore, and survive in an endless block world" },
    { id: nextGameId++, name: "Grand Theft Auto V", price: 39.99, genre: "Action", platform: ["PC", "PS5", "Xbox"], stock: 300, description: "Open-world crime adventure" },
    { id: nextGameId++, name: "Fortnite", price: 0, genre: "Battle Royale", platform: ["PC", "PS5", "Xbox", "Switch", "Mobile"], stock: 999999, description: "Free-to-play battle royale game" }
  ];
  games.push(...sampleGames);
};

// Authentication Middleware
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid or expired token' });
    }
    req.user = user;
    next();
  });
};

// ==================== USER ROUTES ====================

// Register new user
app.post('/api/auth/register',
  [
    body('email').isEmail().normalizeEmail(),
    body('password').isLength({ min: 6 }),
    body('username').isLength({ min: 3 }).trim()
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { email, password, username } = req.body;

    // Check if user already exists
    const existingUser = users.find(u => u.email === email);
    if (existingUser) {
      return res.status(400).json({ error: 'User already exists' });
    }

    try {
      const hashedPassword = await bcrypt.hash(password, 10);
      const user = {
        id: users.length + 1,
        email,
        username,
        password: hashedPassword,
        createdAt: new Date(),
        walletBalance: 0
      };
      users.push(user);

      const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
      
      res.status(201).json({
        message: 'User registered successfully',
        token,
        user: { id: user.id, email: user.email, username: user.username, walletBalance: user.walletBalance }
      });
    } catch (error) {
      res.status(500).json({ error: 'Error creating user' });
    }
  }
);

// Login user
app.post('/api/auth/login',
  [
    body('email').isEmail().normalizeEmail(),
    body('password').exists()
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { email, password } = req.body;
    const user = users.find(u => u.email === email);

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    try {
      const validPassword = await bcrypt.compare(password, user.password);
      if (!validPassword) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
      
      res.json({
        message: 'Login successful',
        token,
        user: { id: user.id, email: user.email, username: user.username, walletBalance: user.walletBalance }
      });
    } catch (error) {
      res.status(500).json({ error: 'Error during login' });
    }
  }
);

// Get user profile
app.get('/api/users/profile', authenticateToken, (req, res) => {
  const user = users.find(u => u.id === req.user.id);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }
  res.json({ id: user.id, email: user.email, username: user.username, walletBalance: user.walletBalance });
});

// Add funds to wallet
app.post('/api/users/wallet', authenticateToken, (req, res) => {
  const { amount } = req.body;
  if (!amount || amount <= 0) {
    return res.status(400).json({ error: 'Invalid amount' });
  }

  const user = users.find(u => u.id === req.user.id);
  if (user) {
    user.walletBalance += amount;
    res.json({ message: 'Funds added successfully', walletBalance: user.walletBalance });
  } else {
    res.status(404).json({ error: 'User not found' });
  }
});

// ==================== GAME ROUTES ====================

// Get all games (with optional filtering)
app.get('/api/games', (req, res) => {
  const { genre, platform, search } = req.query;
  let filteredGames = [...games];

  if (genre) {
    filteredGames = filteredGames.filter(g => g.genre.toLowerCase() === genre.toLowerCase());
  }
  if (platform) {
    filteredGames = filteredGames.filter(g => g.platform.some(p => p.toLowerCase() === platform.toLowerCase()));
  }
  if (search) {
    filteredGames = filteredGames.filter(g => g.name.toLowerCase().includes(search.toLowerCase()));
  }

  res.json(filteredGames);
});

// Get single game by ID
app.get('/api/games/:id', (req, res) => {
  const game = games.find(g => g.id === parseInt(req.params.id));
  if (!game) {
    return res.status(404).json({ error: 'Game not found' });
  }
  res.json(game);
});

// Get games by genre
app.get('/api/games/genre/:genre', (req, res) => {
  const genreGames = games.filter(g => g.genre.toLowerCase() === req.params.genre.toLowerCase());
  res.json(genreGames);
});

// ==================== CART & ORDER ROUTES ====================

// User's cart (in-memory per session - in production, store in database)
const userCarts = new Map();

// Get user's cart
app.get('/api/cart', authenticateToken, (req, res) => {
  const cart = userCarts.get(req.user.id) || [];
  res.json(cart);
});

// Add item to cart
app.post('/api/cart', authenticateToken, (req, res) => {
  const { gameId, quantity = 1 } = req.body;
  const game = games.find(g => g.id === gameId);
  
  if (!game) {
    return res.status(404).json({ error: 'Game not found' });
  }
  if (game.stock < quantity) {
    return res.status(400).json({ error: 'Insufficient stock' });
  }

  let cart = userCarts.get(req.user.id) || [];
  const existingItem = cart.find(item => item.gameId === gameId);
  
  if (existingItem) {
    existingItem.quantity += quantity;
  } else {
    cart.push({ gameId, name: game.name, price: game.price, quantity, platform: game.platform[0] });
  }
  
  userCarts.set(req.user.id, cart);
  res.json({ message: 'Item added to cart', cart });
});

// Remove item from cart
app.delete('/api/cart/:gameId', authenticateToken, (req, res) => {
  let cart = userCarts.get(req.user.id) || [];
  cart = cart.filter(item => item.gameId !== parseInt(req.params.gameId));
  userCarts.set(req.user.id, cart);
  res.json({ message: 'Item removed from cart', cart });
});

// Update cart item quantity
app.put('/api/cart/:gameId', authenticateToken, (req, res) => {
  const { quantity } = req.body;
  const cart = userCarts.get(req.user.id) || [];
  const item = cart.find(i => i.gameId === parseInt(req.params.gameId));
  
  if (item) {
    if (quantity <= 0) {
      return res.status(400).json({ error: 'Quantity must be positive' });
    }
    item.quantity = quantity;
    userCarts.set(req.user.id, cart);
    res.json({ message: 'Cart updated', cart });
  } else {
    res.status(404).json({ error: 'Item not found in cart' });
  }
});

// Checkout and create order
app.post('/api/orders/checkout', authenticateToken, (req, res) => {
  const cart = userCarts.get(req.user.id) || [];
  if (cart.length === 0) {
    return res.status(400).json({ error: 'Cart is empty' });
  }

  const user = users.find(u => u.id === req.user.id);
  let totalAmount = 0;
  const orderItems = [];

  // Calculate total and verify stock
  for (const item of cart) {
    const game = games.find(g => g.id === item.gameId);
    if (!game) {
      return res.status(400).json({ error: `Game ${item.name} no longer available` });
    }
    if (game.stock < item.quantity) {
      return res.status(400).json({ error: `Insufficient stock for ${game.name}` });
    }
    const itemTotal = game.price * item.quantity;
    totalAmount += itemTotal;
    orderItems.push({
      gameId: game.id,
      name: game.name,
      price: game.price,
      quantity: item.quantity,
      subtotal: itemTotal
    });
  }

  // Check wallet balance
  if (user.walletBalance < totalAmount) {
    return res.status(400).json({ error: 'Insufficient wallet balance', needed: totalAmount, available: user.walletBalance });
  }

  // Process order
  user.walletBalance -= totalAmount;
  
  // Update stock
  for (const item of cart) {
    const game = games.find(g => g.id === item.gameId);
    game.stock -= item.quantity;
  }

  const order = {
    id: nextOrderId++,
    userId: req.user.id,
    items: orderItems,
    totalAmount,
    status: 'completed',
    createdAt: new Date(),
    platform: 'Gaming Store'
  };
  orders.push(order);

  // Clear cart
  userCarts.delete(req.user.id);

  res.json({
    message: 'Order completed successfully',
    order,
    walletBalance: user.walletBalance
  });
});

// Get user's order history
app.get('/api/orders', authenticateToken, (req, res) => {
  const userOrders = orders.filter(o => o.userId === req.user.id);
  res.json(userOrders);
});

// Get specific order
app.get('/api/orders/:id', authenticateToken, (req, res) => {
  const order = orders.find(o => o.id === parseInt(req.params.id) && o.userId === req.user.id);
  if (!order) {
    return res.status(404).json({ error: 'Order not found' });
  }
  res.json(order);
});

// ==================== ADMIN ROUTES (Bonus) ====================

// Add new game (admin only - simplified version without proper admin auth)
app.post('/api/admin/games', authenticateToken, (req, res) => {
  const { name, price, genre, platform, stock, description } = req.body;
  
  if (!name || !price || !genre || !platform || stock === undefined) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const newGame = {
    id: nextGameId++,
    name,
    price,
    genre,
    platform: Array.isArray(platform) ? platform : [platform],
    stock,
    description: description || ''
  };
  
  games.push(newGame);
  res.status(201).json({ message: 'Game added successfully', game: newGame });
});

// Delete game
app.delete('/api/admin/games/:id', authenticateToken, (req, res) => {
  const gameIndex = games.findIndex(g => g.id === parseInt(req.params.id));
  if (gameIndex === -1) {
    return res.status(404).json({ error: 'Game not found' });
  }
  games.splice(gameIndex, 1);
  res.json({ message: 'Game deleted successfully' });
});

// Update game stock
app.patch('/api/admin/games/:id/stock', authenticateToken, (req, res) => {
  const { stock } = req.body;
  const game = games.find(g => g.id === parseInt(req.params.id));
  
  if (!game) {
    return res.status(404).json({ error: 'Game not found' });
  }
  
  game.stock = stock;
  res.json({ message: 'Stock updated', game });
});

// ==================== ROOT ENDPOINT ====================
app.get('/', (req, res) => {
  res.json({
    name: 'Gaming Store API',
    version: '1.0.0',
    endpoints: {
      auth: ['POST /api/auth/register', 'POST /api/auth/login'],
      games: ['GET /api/games', 'GET /api/games/:id', 'GET /api/games/genre/:genre'],
      cart: ['GET /api/cart', 'POST /api/cart', 'DELETE /api/cart/:gameId', 'PUT /api/cart/:gameId'],
      orders: ['GET /api/orders', 'GET /api/orders/:id', 'POST /api/orders/checkout'],
      user: ['GET /api/users/profile', 'POST /api/users/wallet']
    }
  });
});

// Initialize sample data and start server
initializeGames();

app.listen(PORT, () => {
  console.log(` Gaming Store Server is running on http://localhost:${PORT}`);
  console.log(` API Documentation available at http://localhost:${PORT}`);
});
