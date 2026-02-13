class CardGenerator {
  generateCard() {
    const card = {
      B: [],
      I: [],
      N: [],
      G: [],
      O: []
    };

    // Generate numbers for each column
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
      
      // Sort numbers
      card[column].sort((a, b) => a - b);
    }

    // Free space
    card.N[2] = '*';
    
    return card;
  }

  formatCard(card) {
    let display = '🎰 *Your Bingo Card* 🎰\n\n';
    display += '```\n';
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
}

module.exports = CardGenerator;