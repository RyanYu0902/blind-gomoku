/**
 * Blind Gomoku（盲五子棋）三段難度電腦 AI 引擎
 * 支援難度：
 * - easy（簡單）：基礎攻防與適度隨機性，適合熟悉盲棋記憶
 * - medium（中等）：雙向完整棋型啟發式評估，攻守兼備
 * - hard（困難）：啟發式候選排序 + Minimax Alpha-Beta 剪枝搜尋，具備多步殺棋與拆解威脅能力
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BlindGomoku = root.BlindGomoku || {};
    root.BlindGomoku.AI = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DIRECTIONS = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1]
  ];

  var SCORES = {
    FIVE: 1000000,
    OPEN_FOUR: 120000,
    CLOSED_FOUR: 18000,
    OPEN_THREE: 14000,
    DOUBLE_THREAT_BONUS: 35000,
    CLOSED_THREE: 1600,
    OPEN_TWO: 850,
    CLOSED_TWO: 140,
    ONE: 20
  };

  function isInside(size, r, c) {
    return r >= 0 && r < size && c >= 0 && c < size;
  }

  /**
   * 取得距離現有棋子 radius 格內的所有空位候選點
   */
  function getCandidateMoves(matrix, radius) {
    var size = matrix.length;
    var rLimit = radius || 2;
    var visited = [];
    var hasAnyPiece = false;

    for (var i = 0; i < size; i++) {
      visited.push(new Array(size).fill(false));
    }

    var candidates = [];
    for (var r = 0; r < size; r++) {
      for (var c = 0; c < size; c++) {
        if (matrix[r][c] !== 0) {
          hasAnyPiece = true;
          for (var dr = -rLimit; dr <= rLimit; dr++) {
            for (var dc = -rLimit; dc <= rLimit; dc++) {
              var nr = r + dr;
              var nc = c + dc;
              if (isInside(size, nr, nc) && matrix[nr][nc] === 0 && !visited[nr][nc]) {
                visited[nr][nc] = true;
                candidates.push({ row: nr, col: nc });
              }
            }
          }
        }
      }
    }

    if (!hasAnyPiece) {
      var center = Math.floor(size / 2);
      return [{ row: center, col: center }];
    }

    return candidates;
  }

  /**
   * 評估單一方向在假設 (row, col) 放入 owner 棋子後的棋型分數與威脅等級
   */
  function evaluateDirection(matrix, row, col, dr, dc, owner) {
    var size = matrix.length;
    var count = 1;
    var openEnds = 0;
    var jumpBonus = 0;

    // 正向掃描
    var r = row + dr;
    var c = col + dc;
    while (isInside(size, r, c) && matrix[r][c] === owner) {
      count++;
      r += dr;
      c += dc;
    }
    if (isInside(size, r, c) && matrix[r][c] === 0) {
      openEnds++;
      // 檢查隔一空位的跳連（例如 XX_X）
      var jr = r + dr;
      var jc = c + dc;
      if (isInside(size, jr, jc) && matrix[jr][jc] === owner) {
        jumpBonus += 1;
      }
    }

    // 反向掃描
    r = row - dr;
    c = col - dc;
    while (isInside(size, r, c) && matrix[r][c] === owner) {
      count++;
      r -= dr;
      c -= dc;
    }
    if (isInside(size, r, c) && matrix[r][c] === 0) {
      openEnds++;
      var jr2 = r - dr;
      var jc2 = c - dc;
      if (isInside(size, jr2, jc2) && matrix[jr2][jc2] === owner) {
        jumpBonus += 1;
      }
    }

    if (count >= 5) {
      return { score: SCORES.FIVE, isThreat: true, isFive: true };
    }

    // 檢查該方向最大可用空間是否足以連成 5 子（若兩端被堵死且總空間 < 5 則無價值）
    var space = 1;
    r = row + dr;
    c = col + dc;
    while (isInside(size, r, c) && (matrix[r][c] === owner || matrix[r][c] === 0) && space < 6) {
      space++;
      r += dr;
      c += dc;
    }
    r = row - dr;
    c = col - dc;
    while (isInside(size, r, c) && (matrix[r][c] === owner || matrix[r][c] === 0) && space < 9) {
      space++;
      r -= dr;
      c -= dc;
    }
    if (space < 5) {
      return { score: 0, isThreat: false, isFive: false };
    }

    if (count === 4) {
      if (openEnds === 2) return { score: SCORES.OPEN_FOUR, isThreat: true, isFive: false };
      if (openEnds === 1) return { score: SCORES.CLOSED_FOUR, isThreat: true, isFive: false };
      return { score: 0, isThreat: false, isFive: false };
    }

    if (count === 3) {
      if (jumpBonus > 0 && openEnds >= 1) {
        // 跳衝四
        return { score: SCORES.CLOSED_FOUR * 0.85, isThreat: true, isFive: false };
      }
      if (openEnds === 2) return { score: SCORES.OPEN_THREE, isThreat: true, isFive: false };
      if (openEnds === 1) return { score: SCORES.CLOSED_THREE, isThreat: false, isFive: false };
      return { score: 0, isThreat: false, isFive: false };
    }

    if (count === 2) {
      if (jumpBonus > 0 && openEnds === 2) {
        // 跳活三（XX_X 潛力）
        return { score: SCORES.OPEN_THREE * 0.72, isThreat: true, isFive: false };
      }
      if (openEnds === 2) return { score: SCORES.OPEN_TWO, isThreat: false, isFive: false };
      if (openEnds === 1) return { score: SCORES.CLOSED_TWO, isThreat: false, isFive: false };
      return { score: 0, isThreat: false, isFive: false };
    }

    if (count === 1 && openEnds === 2) {
      return { score: SCORES.ONE + jumpBonus * 120, isThreat: false, isFive: false };
    }

    return { score: 0, isThreat: false, isFive: false };
  }

  /**
   * 評估在 (row, col) 落子對 owner 的綜合戰術價值
   */
  function evaluatePointForOwner(matrix, row, col, owner) {
    var total = 0;
    var threatCount = 0;
    var isFive = false;

    for (var d = 0; d < DIRECTIONS.length; d++) {
      var res = evaluateDirection(matrix, row, col, DIRECTIONS[d][0], DIRECTIONS[d][1], owner);
      total += res.score;
      if (res.isThreat) threatCount++;
      if (res.isFive) isFive = true;
    }

    // 雙活三／衝四活三等複合殺棋巨額加成
    if (threatCount >= 2 && !isFive) {
      total += SCORES.DOUBLE_THREAT_BONUS * (threatCount - 1);
    }

    // 中心位置微幅偏好（0 ~ 14 分）
    var center = (matrix.length - 1) / 2;
    var dist = Math.abs(row - center) + Math.abs(col - center);
    var positional = Math.max(0, 14 - dist);

    return total + positional;
  }

  /**
   * 對所有候選點進行快篩與排序
   */
  function rankCandidates(matrix, aiOwner, humanOwner, defenseWeight) {
    var candidates = getCandidateMoves(matrix, 2);
    var ranked = [];

    for (var i = 0; i < candidates.length; i++) {
      var pt = candidates[i];
      var attack = evaluatePointForOwner(matrix, pt.row, pt.col, aiOwner);
      var defense = evaluatePointForOwner(matrix, pt.row, pt.col, humanOwner);

      // 若能直接五連，優先級最高；其次是對手下一步能五連必須攔截
      var combined;
      if (attack >= SCORES.FIVE) {
        combined = SCORES.FIVE * 10 + attack;
      } else if (defense >= SCORES.FIVE) {
        combined = SCORES.FIVE * 5 + defense;
      } else {
        combined = attack + defense * defenseWeight;
      }

      ranked.push({
        row: pt.row,
        col: pt.col,
        attack: attack,
        defense: defense,
        score: combined
      });
    }

    ranked.sort(function (a, b) {
      return b.score - a.score;
    });

    return ranked;
  }

  /**
   * 檢查某點落子是否直接形成 5 連線
   */
  function checkImmediateFive(matrix, row, col, owner) {
    var size = matrix.length;
    for (var d = 0; d < DIRECTIONS.length; d++) {
      var dr = DIRECTIONS[d][0];
      var dc = DIRECTIONS[d][1];
      var count = 1;
      var r = row + dr;
      var c = col + dc;
      while (isInside(size, r, c) && matrix[r][c] === owner) {
        count++;
        r += dr;
        c += dc;
      }
      r = row - dr;
      c = col - dc;
      while (isInside(size, r, c) && matrix[r][c] === owner) {
        count++;
        r -= dr;
        c -= dc;
      }
      if (count >= 5) return true;
    }
    return false;
  }

  /**
   * 靜態盤面快速評估（用於 Minimax 葉節點）
   */
  function evaluateBoardStatic(matrix, aiOwner, humanOwner) {
    var candidates = getCandidateMoves(matrix, 1);
    var aiBest = 0;
    var aiSum = 0;
    var humanBest = 0;
    var humanSum = 0;

    for (var i = 0; i < candidates.length; i++) {
      var r = candidates[i].row;
      var c = candidates[i].col;
      var aScore = evaluatePointForOwner(matrix, r, c, aiOwner);
      var hScore = evaluatePointForOwner(matrix, r, c, humanOwner);
      if (aScore > aiBest) aiBest = aScore;
      if (hScore > humanBest) humanBest = hScore;
      aiSum += aScore;
      humanSum += hScore;
    }

    return (aiBest * 1.2 + aiSum * 0.18) - (humanBest * 1.35 + humanSum * 0.2);
  }

  /**
   * Minimax + Alpha-Beta 剪枝（供困難模式使用）
   */
  function minimax(matrix, depth, alpha, beta, isMaximizing, aiOwner, humanOwner) {
    if (depth === 0) {
      return evaluateBoardStatic(matrix, aiOwner, humanOwner);
    }

    var currentOwner = isMaximizing ? aiOwner : humanOwner;
    var opponentOwner = isMaximizing ? humanOwner : aiOwner;
    var ranked = rankCandidates(matrix, currentOwner, opponentOwner, 1.08);
    var branchLimit = depth >= 2 ? 8 : 6;
    var moves = ranked.slice(0, branchLimit);

    if (moves.length === 0) {
      return 0;
    }

    if (isMaximizing) {
      var maxEval = -Infinity;
      for (var i = 0; i < moves.length; i++) {
        var m = moves[i];
        if (checkImmediateFive(matrix, m.row, m.col, aiOwner)) {
          return SCORES.FIVE * (depth + 2);
        }
        matrix[m.row][m.col] = aiOwner;
        var evalScore = minimax(matrix, depth - 1, alpha, beta, false, aiOwner, humanOwner);
        matrix[m.row][m.col] = 0;

        if (evalScore > maxEval) maxEval = evalScore;
        if (evalScore > alpha) alpha = evalScore;
        if (beta <= alpha) break;
      }
      return maxEval;
    } else {
      var minEval = Infinity;
      for (var j = 0; j < moves.length; j++) {
        var hm = moves[j];
        if (checkImmediateFive(matrix, hm.row, hm.col, humanOwner)) {
          return -SCORES.FIVE * (depth + 2);
        }
        matrix[hm.row][hm.col] = humanOwner;
        var hEval = minimax(matrix, depth - 1, alpha, beta, true, aiOwner, humanOwner);
        matrix[hm.row][hm.col] = 0;

        if (hEval < minEval) minEval = hEval;
        if (hEval < beta) beta = hEval;
        if (beta <= alpha) break;
      }
      return minEval;
    }
  }

  /**
   * 依難度選擇電腦下一步座標
   * @param {number[][]} ownerMatrix 0/1/2 陣營矩陣
   * @param {string} difficulty 'easy' | 'medium' | 'hard'
   * @param {number} [aiOwner=2]
   * @param {number} [humanOwner=1]
   * @returns {{ row: number, col: number }}
   */
  function chooseMove(ownerMatrix, difficulty, aiOwner, humanOwner) {
    aiOwner = aiOwner || 2;
    humanOwner = humanOwner || 1;
    difficulty = difficulty || 'medium';

    // 複製一份矩陣避免搜尋過程污染外部狀態
    var matrix = ownerMatrix.map(function (row) {
      return row.slice();
    });

    // 1. 簡單模式（Easy）：自己有 5 連必下；對對手防守敏感度較低並帶有隨機挑選
    if (difficulty === 'easy') {
      var easyRanked = rankCandidates(matrix, aiOwner, humanOwner, 0.62);
      if (easyRanked.length === 0) return null;

      // 自己直接連五必勝
      if (easyRanked[0].attack >= SCORES.FIVE) {
        return { row: easyRanked[0].row, col: easyRanked[0].col };
      }

      // 對手有連五威脅時，75% 機率攔截，25% 機率失誤
      if (easyRanked[0].defense >= SCORES.FIVE && Math.random() < 0.75) {
        return { row: easyRanked[0].row, col: easyRanked[0].col };
      }

      // 從前 5 個合理候選點加權隨機挑選
      var poolSize = Math.min(5, easyRanked.length);
      var weights = [0.42, 0.25, 0.16, 0.10, 0.07];
      var totalWeight = 0;
      for (var w = 0; w < poolSize; w++) totalWeight += weights[w];

      var roll = Math.random() * totalWeight;
      var acc = 0;
      for (var idx = 0; idx < poolSize; idx++) {
        acc += weights[idx];
        if (roll <= acc) {
          return { row: easyRanked[idx].row, col: easyRanked[idx].col };
        }
      }
      return { row: easyRanked[0].row, col: easyRanked[0].col };
    }

    // 2. 中等模式（Medium）：完整雙向棋型啟發式，攻防嚴謹
    if (difficulty === 'medium') {
      var medRanked = rankCandidates(matrix, aiOwner, humanOwner, 1.06);
      if (medRanked.length === 0) return null;

      var topScore = medRanked[0].score;
      var topChoices = medRanked.filter(function (item) {
        return item.score >= topScore * 0.97;
      });
      var picked = topChoices[Math.floor(Math.random() * topChoices.length)];
      return { row: picked.row, col: picked.col };
    }

    // 3. 困難模式（Hard）：立即殺棋短路 + Minimax Alpha-Beta 深度搜尋
    var hardRanked = rankCandidates(matrix, aiOwner, humanOwner, 1.15);
    if (hardRanked.length === 0) return null;

    // 若能立即五連獲勝，直接落子
    for (var i = 0; i < hardRanked.length; i++) {
      if (checkImmediateFive(matrix, hardRanked[i].row, hardRanked[i].col, aiOwner)) {
        return { row: hardRanked[i].row, col: hardRanked[i].col };
      }
    }

    // 若對手有立即五連點，必須優先阻擋其中威脅最大的點
    for (var j = 0; j < hardRanked.length; j++) {
      if (checkImmediateFive(matrix, hardRanked[j].row, hardRanked[j].col, humanOwner)) {
        return { row: hardRanked[j].row, col: hardRanked[j].col };
      }
    }

    // 若自己有一步成活四的必殺點，直接進攻（除非對手也有衝四以上威脅）
    if (hardRanked[0].attack >= SCORES.OPEN_FOUR && hardRanked[0].defense < SCORES.CLOSED_FOUR) {
      return { row: hardRanked[0].row, col: hardRanked[0].col };
    }

    // Minimax 深度 3 層前瞻搜尋（自己落子 + 對手應手 + 自己下一手反擊 + 靜態估值 = 實質 4 步視野）
    var searchCandidates = hardRanked.slice(0, 10);
    var bestMove = searchCandidates[0];
    var bestValue = -Infinity;

    for (var k = 0; k < searchCandidates.length; k++) {
      var cand = searchCandidates[k];
      matrix[cand.row][cand.col] = aiOwner;
      // 結合前瞻搜尋與當步啟發式微調避免同分盲走
      var searchVal = minimax(matrix, 2, -Infinity, Infinity, false, aiOwner, humanOwner) + cand.score * 0.12;
      matrix[cand.row][cand.col] = 0;

      if (searchVal > bestValue) {
        bestValue = searchVal;
        bestMove = cand;
      }
    }

    return { row: bestMove.row, col: bestMove.col };
  }

  return {
    chooseMove: chooseMove,
    evaluatePointForOwner: evaluatePointForOwner
  };
});
