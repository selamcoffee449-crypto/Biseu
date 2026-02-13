class GameManager {
  constructor(db, bot) {
    this.db = db;
    this.bot = bot;
  }

  async createGame(chatId, prize = 252) {
    try {
      const activeGame = await this.db.getActiveGame();
      if (activeGame) {
        return { success: false, message: 'A game is already active!' };
      }

      const result = await this.db.createGame(chatId, prize);
      return { success: true, gameId: result.id };
    } catch (error) {
      console.error('Error creating game:', error);
      return { success: false, message: 'Error creating game' };
    }
  }

  async joinGame(chatId, userId, username) {
    try {
      const game = await this.db.getActiveGame();
      if (!game) {
        return { success: false, message: 'No active game. Start one with /newgame' };
      }

      // Check if already joined
      const existingCard = await this.db.getUserCard(userId);
      if (existingCard && existingCard.game_id === game.id) {
        return { success: false, message: 'You already joined this game!' };
      }

      // Check balance
      const balance = await this.db.getUserBalance(userId);
      if (balance < 5) {
        return { success: false, message: 'Insufficient balance! Need 5 ETB to join.' };
      }

      // Get player count
      const players = await this.db.getGamePlayers(game.id);
      if (players.length >= 63) {
        return { success: false, message: 'Game is full (max 63 players)!' };
      }

      // Generate card
      const cardNumber = players.length + 1;
      const cardData = this.generateBingoCard();

      // Save to database
      await this.db.addPlayer(game.id, userId, cardNumber, cardData);
      await this.db.updateBalance(userId, -5);
      await this.db.addTransaction(userId, -5, 'join', game.id);

      return {
        success: true,
        gameId: game.id,
        cardNumber: cardNumber,
        card: cardData
      };
    } catch (error) {
      console.error('Error joining game:', error);
      return { success: false, message: 'Error joining game' };
    }
  }

  async callNumber(chatId, number) {
    try {
      const game = await this.db.getActiveGame();
      if (!game) {
        return { success: false, message: 'No active game' };
      }

      let calledNumbers = JSON.parse(game.called_numbers || '[]');
      
      if (calledNumbers.includes(number)) {
        return { success: false, message: `Number ${number} already called!` };
      }

      calledNumbers.push(number);
      calledNumbers.sort((a, b) => a - b);
      
      await this.db.updateCalledNumbers(game.id, calledNumbers);

      // Announce the number
      const column = this.getBingoColumn(number);
      await this.bot.sendMessage(chatId, 
        `🔢 *Number Called: ${column}${number}* 🔢\n\n` +
        `Total called: ${calledNumbers.length}/75`,
        { parse_mode: 'Markdown' }
      );

      // Check for winners
      const winners = await this.checkWinners(game.id, calledNumbers);
      
      if (winners.length > 0) {
        const prizePerWinner = Math.floor(game.prize / winners.length);
        
        // Update balances for winners
        for (const winner of winners) {
          await this.db.updateBalance(winner.user_id, prizePerWinner);
          await this.db.addTransaction(winner.user_id, prizePerWinner, 'win', game.id);
        }
        
        await this.db.endGame(game.id);
        
        return {
          success: true,
          winners: winners,
          prize: game.prize
        };
      }

      return { success: true };
    } catch (error) {
      console.error('Error calling number:', error);
      return { success: false, message: 'Error calling number' };
    }
  }

  generateBingoCard() {
    const card = {
      B: [],
      I: [],
      N: [],
      G: [],
      O: []
    };

    // Generate 5 numbers for each column
    for (let col = 0; col < 5; col++) {
      const column = ['B', 'I', 'N', 'G', 'O'][col];
      const min = col * 15 + 1;
      const max = (col + 1) * 15;
      
      while (card[column].length < 5) {
        const num = Math.floor(Math.random() * (max - min + 1)) + min;
        if (!card[column].includes(num)) {
          card[column].push(num);
        }
      }
      
      // Sort numbers in each column
      card[column].sort((a, b) => a - b);
    }

    // Free space in the middle (N column, 3rd row)
    card.N[2] = '*';
    
    return card;
  }

  formatCard(card) {
    let display = '```\n';
    display += ' B  I  N  G  O\n';
    
    for (let row = 0; row < 5; row++) {
      let rowStr = '';
      for (const col of ['B', 'I', 'N', 'G', 'O']) {
        const val = card[col][row];
        rowStr += val.toString().padStart(2, ' ') + ' ';
      }
      display += rowStr + '\n';
    }
    display += '```';
    
    return display;
  }

  formatCardWithMarks(card, calledNumbers) {
    let display = '```\n';
    display += ' B  I  N  G  O\n';
    
    for (let row = 0; row < 5; row++) {
      let rowStr = '';
      for (const col of ['B', 'I', 'N', 'G', 'O']) {
        let val = card[col][row];
        if (val !== '*' && calledNumbers.includes(val)) {
          val = '✓' + val.toString().padStart(1, ' ');
        } else {
          val = val.toString().padStart(2, ' ');
        }
        rowStr += val + ' ';
      }
      display += rowStr + '\n';
    }
    display += '```';
    
    return display;
  }

  getBingoColumn(number) {
    if (number <= 15) return 'B';
    if (number <= 30) return 'I';
    if (number <= 45) return 'N';
    if (number <= 60) return 'G';
    return 'O';
  }

  async checkWinners(gameId, calledNumbers) {
    const players = await this.db.getGamePlayers(gameId);
    const winners = [];

    for (const player of players) {
      const card = JSON.parse(player.card_data);
      if (this.checkBingo(card, calledNumbers)) {
        winners.push(player);
      }
    }

    return winners;
  }

  checkBingo(card, calledNumbers) {
    // Check rows
    for (let row = 0; row < 5; row++) {
      let rowComplete = true;
      for (const col of ['B', 'I', 'N', 'G', 'O']) {
        const val = card[col][row];
        if (val !== '*' && !calledNumbers.includes(val)) {
          rowComplete = false;
          break;
        }
      }
      if (rowComplete) return true;
    }

    // Check columns
    for (const col of ['B', 'I', 'N', 'G', 'O']) {
      let colComplete = true;
      for (let row = 0; row < 5; row++) {
        const val = card[col][row];
        if (val !== '*' && !calledNumbers.includes(val)) {
          colComplete = false;
          break;
        }
      }
      if (colComplete) return true;
    }

    // Check diagonals
    let diag1Complete = true;
    let diag2Complete = true;
    const cols = ['B', 'I', 'N', 'G', 'O'];
    
    for (let i = 0; i < 5; i++) {
      // Main diagonal
      let val1 = card[cols[i]][i];
      if (val1 !== '*' && !calledNumbers.includes(val1)) {
        diag1Complete = false;
      }
      
      // Other diagonal
      let val2 = card[cols[i]][4 - i];
      if (val2 !== '*' && !calledNumbers.includes(val2)) {
        diag2Complete = false;
      }
    }

    return diag1Complete || diag2Complete;
  }
}

module.exports = GameManager;