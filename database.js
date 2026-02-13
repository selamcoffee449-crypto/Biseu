const sqlite3 = require('sqlite3').verbose();
const path = require('path');

class Database {
  constructor() {
    this.db = new sqlite3.Database(path.join(__dirname, 'bingo.db'));
    this.init();
  }

  init() {
    this.db.serialize(() => {
      // Users table
      this.db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY,
        username TEXT,
        balance INTEGER DEFAULT 100,
        joined_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);

      // Games table
      this.db.run(`CREATE TABLE IF NOT EXISTS games (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        chat_id INTEGER,
        prize INTEGER DEFAULT 252,
        status TEXT DEFAULT 'active',
        called_numbers TEXT DEFAULT '[]',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);

      // Cards table
      this.db.run(`CREATE TABLE IF NOT EXISTS cards (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        game_id INTEGER,
        user_id INTEGER,
        card_number INTEGER,
        card_data TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(game_id) REFERENCES games(id),
        FOREIGN KEY(user_id) REFERENCES users(id)
      )`);

      // Transactions table
      this.db.run(`CREATE TABLE IF NOT EXISTS transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        amount INTEGER,
        type TEXT,
        game_id INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id)
      )`);
    });
  }

  initUser(userId, username) {
    return new Promise((resolve, reject) => {
      this.db.get('SELECT * FROM users WHERE id = ?', [userId], (err, row) => {
        if (err) reject(err);
        if (!row) {
          this.db.run('INSERT INTO users (id, username, balance) VALUES (?, ?, ?)', 
            [userId, username, 100], (err) => {
              if (err) reject(err);
              resolve();
            });
        } else {
          resolve();
        }
      });
    });
  }

  getActiveGame() {
    return new Promise((resolve, reject) => {
      this.db.get('SELECT * FROM games WHERE status = "active" ORDER BY id DESC LIMIT 1', 
        (err, row) => {
          if (err) reject(err);
          resolve(row);
        });
    });
  }

  createGame(chatId, prize) {
    return new Promise((resolve, reject) => {
      this.db.run('INSERT INTO games (chat_id, prize) VALUES (?, ?)',
        [chatId, prize], function(err) {
          if (err) reject(err);
          resolve({ id: this.lastID });
        });
    });
  }

  addPlayer(gameId, userId, cardNumber, cardData) {
    return new Promise((resolve, reject) => {
      this.db.run('INSERT INTO cards (game_id, user_id, card_number, card_data) VALUES (?, ?, ?, ?)',
        [gameId, userId, cardNumber, JSON.stringify(cardData)], function(err) {
          if (err) reject(err);
          resolve(this.lastID);
        });
    });
  }

  getUserCard(userId) {
    return new Promise((resolve, reject) => {
      this.db.get(`
        SELECT c.*, g.id as game_id, g.called_numbers 
        FROM cards c
        JOIN games g ON c.game_id = g.id
        WHERE c.user_id = ? AND g.status = 'active'
        ORDER BY c.created_at DESC LIMIT 1
      `, [userId], (err, row) => {
        if (err) reject(err);
        if (row && row.card_data) {
          row.card_data = JSON.parse(row.card_data);
        }
        resolve(row);
      });
    });
  }

  getGamePlayers(gameId) {
    return new Promise((resolve, reject) => {
      this.db.all(`
        SELECT c.*, u.username 
        FROM cards c
        JOIN users u ON c.user_id = u.id
        WHERE c.game_id = ?
      `, [gameId], (err, rows) => {
        if (err) reject(err);
        resolve(rows);
      });
    });
  }

  updateCalledNumbers(gameId, numbers) {
    return new Promise((resolve, reject) => {
      this.db.run('UPDATE games SET called_numbers = ? WHERE id = ?',
        [JSON.stringify(numbers), gameId], (err) => {
          if (err) reject(err);
          resolve();
        });
    });
  }

  endGame(gameId) {
    return new Promise((resolve, reject) => {
      this.db.run('UPDATE games SET status = "ended" WHERE id = ?',
        [gameId], (err) => {
          if (err) reject(err);
          resolve();
        });
    });
  }

  addTransaction(userId, amount, type, gameId) {
    return new Promise((resolve, reject) => {
      this.db.run('INSERT INTO transactions (user_id, amount, type, game_id) VALUES (?, ?, ?, ?)',
        [userId, amount, type, gameId], (err) => {
          if (err) reject(err);
          resolve();
        });
    });
  }

  updateBalance(userId, amount) {
    return new Promise((resolve, reject) => {
      this.db.run('UPDATE users SET balance = balance + ? WHERE id = ?',
        [amount, userId], (err) => {
          if (err) reject(err);
          resolve();
        });
    });
  }

  getUserBalance(userId) {
    return new Promise((resolve, reject) => {
      this.db.get('SELECT balance FROM users WHERE id = ?', [userId], (err, row) => {
        if (err) reject(err);
        resolve(row ? row.balance : 0);
      });
    });
  }
}

module.exports = Database;