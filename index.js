const TelegramBot = require('node-telegram-bot-api');
const express = require('express');
const dotenv = require('dotenv');
const Database = require('./database');
const GameManager = require('./games');
const CardGenerator = require('./cards');

dotenv.config();

const token = process.env.BOT_TOKEN;
const bot = new TelegramBot(token, { polling: true });
const app = express();
const db = new Database();
const gameManager = new GameManager(db, bot);
const cardGenerator = new CardGenerator();

// Health check for Railway
app.get('/', (req, res) => {
  res.send('Bingo Bot is running!');
});

app.listen(process.env.PORT || 8080, () => {
  console.log(`Server is running on port ${process.env.PORT || 8080}`);
});

// Bot commands
bot.setMyCommands([
  { command: '/start', description: 'Start the bot' },
  { command: '/newgame', description: 'Create a new bingo game' },
  { command: '/join', description: 'Join current game' },
  { command: '/mycard', description: 'View your bingo card' },
  { command: '/call', description: 'Call a number (admin only)' },
  { command: '/status', description: 'Check game status' },
  { command: '/balance', description: 'Check your balance' }
]);

// User states
const userStates = {};

// Start command
bot.onText(/\/start/, async (msg) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  
  await db.initUser(userId, msg.from.username || 'Player');
  
  const welcomeMessage = `
🎰 *Welcome to Bingo Bot!* 🎰

Commands:
/join - Join current game (Cost: 5 ETB)
/newgame - Start a new game (Admin only)
/mycard - View your bingo card
/call [number] - Call a number (Admin only)
/status - Check game status
/balance - Check your balance

*How to play:*
1. Join a game (5 ETB)
2. Get your unique bingo card
3. Watch for called numbers
4. Mark your card
5. Call BINGO when you win!

First game ID: 90802
  `;
  
  bot.sendMessage(chatId, welcomeMessage, { parse_mode: 'Markdown' });
});

// New game command
bot.onText(/\/newgame/, async (msg) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  
  // Check if admin (you can modify this)
  if (userId.toString() !== process.env.ADMIN_ID) {
    return bot.sendMessage(chatId, 'Only admin can start new games!');
  }
  
  const result = await gameManager.createGame(chatId, 252); // Prize: 252 ETB like in image
  
  if (result.success) {
    bot.sendMessage(chatId, 
      `🎮 *New Bingo Game Created!* 🎮\n\n` +
      `Game ID: ${result.gameId}\n` +
      `Prize: 252 ETB\n` +
      `Join cost: 5 ETB\n\n` +
      `Use /join to participate!`,
      { parse_mode: 'Markdown' }
    );
  } else {
    bot.sendMessage(chatId, result.message);
  }
});

// Join game
bot.onText(/\/join/, async (msg) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  const username = msg.from.username || msg.from.first_name;
  
  const result = await gameManager.joinGame(chatId, userId, username);
  
  if (result.success) {
    const card = result.card;
    const cardDisplay = cardGenerator.formatCard(card);
    
    bot.sendMessage(chatId, 
      `✅ *Joined Game #${result.gameId}!*\n\n` +
      `Your Card Number: ${result.cardNumber}\n\n` +
      `${cardDisplay}\n\n` +
      `Use /mycard to see your card anytime.\n` +
      `Wait for numbers to be called!`,
      { parse_mode: 'Markdown' }
    );
  } else {
    bot.sendMessage(chatId, result.message);
  }
});

// View my card
bot.onText(/\/mycard/, async (msg) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  
  const card = await db.getUserCard(userId);
  
  if (!card) {
    return bot.sendMessage(chatId, 'You don\'t have an active card. Join a game with /join');
  }
  
  const game = await db.getActiveGame();
  if (!game) {
    return bot.sendMessage(chatId, 'No active game found.');
  }
  
  const calledNumbers = game.called_numbers ? JSON.parse(game.called_numbers) : [];
  const cardDisplay = cardGenerator.formatCardWithMarks(card.card_data, calledNumbers);
  
  bot.sendMessage(chatId, 
    `🎫 *Your Bingo Card #${card.card_number}*\n\n` +
    `Game: #${game.id}\n` +
    `Numbers called: ${calledNumbers.length}/75\n\n` +
    `${cardDisplay}`,
    { parse_mode: 'Markdown' }
  );
});

// Call number (admin only)
bot.onText(/\/call (.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  const number = parseInt(match[1]);
  
  if (userId.toString() !== process.env.ADMIN_ID) {
    return bot.sendMessage(chatId, 'Only admin can call numbers!');
  }
  
  if (isNaN(number) || number < 1 || number > 75) {
    return bot.sendMessage(chatId, 'Please enter a valid number between 1-75');
  }
  
  const result = await gameManager.callNumber(chatId, number);
  
  if (result.success) {
    // Check for winners
    if (result.winners && result.winners.length > 0) {
      const winnersList = result.winners.map(w => `@${w.username}`).join(', ');
      bot.sendMessage(chatId, 
        `🎉 *BINGO!* 🎉\n\n` +
        `Winner(s): ${winnersList}\n` +
        `Prize: ${result.prize} ETB\n\n` +
        `Congratulations! 🎊`,
        { parse_mode: 'Markdown' }
      );
      
      // Start new game automatically
      setTimeout(async () => {
        const newGame = await gameManager.createGame(chatId, 252);
        if (newGame.success) {
          bot.sendMessage(chatId, 
            `🔄 *New Game Started!*\n\n` +
            `Game ID: ${newGame.gameId}\n` +
            `Use /join to participate!`,
            { parse_mode: 'Markdown' }
          );
        }
      }, 5000);
    }
  } else {
    bot.sendMessage(chatId, result.message);
  }
});

// Game status
bot.onText(/\/status/, async (msg) => {
  const chatId = msg.chat.id;
  
  const game = await db.getActiveGame();
  if (!game) {
    return bot.sendMessage(chatId, 'No active game. Start one with /newgame');
  }
  
  const players = await db.getGamePlayers(game.id);
  const calledNumbers = game.called_numbers ? JSON.parse(game.called_numbers).sort((a,b) => a-b) : [];
  
  // Format called numbers in BINGO columns like the image
  const columns = {
    B: calledNumbers.filter(n => n <= 15),
    I: calledNumbers.filter(n => n > 15 && n <= 30),
    N: calledNumbers.filter(n => n > 30 && n <= 45),
    G: calledNumbers.filter(n => n > 45 && n <= 60),
    O: calledNumbers.filter(n => n > 60 && n <= 75)
  };
  
  let statusMessage = `🎮 *Game #${game.id} Status*\n\n`;
  statusMessage += `Players: ${players.length}/63\n`;
  statusMessage += `Prize: ${game.prize} ETB\n`;
  statusMessage += `Numbers called: ${calledNumbers.length}/75\n\n`;
  
  statusMessage += `*Called Numbers:*\n`;
  statusMessage += `B: ${columns.B.join(' ') || 'none'}\n`;
  statusMessage += `I: ${columns.I.join(' ') || 'none'}\n`;
  statusMessage += `N: ${columns.N.join(' ') || 'none'}\n`;
  statusMessage += `G: ${columns.G.join(' ') || 'none'}\n`;
  statusMessage += `O: ${columns.O.join(' ') || 'none'}\n`;
  
  bot.sendMessage(chatId, statusMessage, { parse_mode: 'Markdown' });
});

// Balance check
bot.onText(/\/balance/, async (msg) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  
  const balance = await db.getUserBalance(userId);
  
  bot.sendMessage(chatId, `💰 Your balance: ${balance} ETB`);
});

console.log('Bingo Bot started...');