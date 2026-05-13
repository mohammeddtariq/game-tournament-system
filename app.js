/**
 * NexTourney - Game Tournament Management System
 * Based on VDM Specification
 */

// ==========================================
// VDM State Representation
// ==========================================
class TournamentState {
    constructor() {
        this.players = {}; // map PlayerID to Player
        this.teams = {}; // map TeamID to Team
        this.matches = {}; // map MatchID to Match
        this.bracket = null; // [Bracket]
        this.prizes = {}; // map PrizeID to Prize
        this.started = false; // bool
        this.ended = false; // bool
    }

    // --- Module 1: Player ---
    registerPlayer(pid, pname) {
        if (this.players[pid] !== undefined) throw new Error("Player ID already exists.");
        if (pname.trim().length === 0) throw new Error("Player name cannot be empty.");
        
        this.players[pid] = {
            playerID: pid,
            name: pname,
            wins: 0,
            losses: 0
        };
    }

    removePlayer(pid) {
        if (this.players[pid] === undefined) throw new Error("Player not found.");
        
        // Check if player is in any team
        for (let tid in this.teams) {
            if (this.teams[tid].members.includes(pid)) {
                throw new Error("Cannot remove player who is currently in a team.");
            }
        }
        delete this.players[pid];
    }

    // --- Module 2: Team ---
    createTeam(tid, tname) {
        if (this.teams[tid] !== undefined) throw new Error("Team ID already exists.");
        if (tname.trim().length === 0) throw new Error("Team name cannot be empty.");
        if (this.started) throw new Error("Cannot create teams after tournament has started.");

        this.teams[tid] = {
            teamID: tid,
            teamName: tname,
            members: [], // set of PlayerID
            status: "ACTIVE",
            wins: 0
        };
    }

    addPlayerToTeam(tid, pid) {
        if (this.teams[tid] === undefined) throw new Error("Team not found.");
        if (this.players[pid] === undefined) throw new Error("Player not found.");
        if (this.teams[tid].status !== "ACTIVE") throw new Error("Team is not active.");
        if (this.started) throw new Error("Cannot modify teams after tournament has started.");
        
        // Check if player is in ANY team (Invariant: members inter = {})
        for (let t in this.teams) {
            if (this.teams[t].members.includes(pid)) {
                throw new Error("Player is already in a team.");
            }
        }

        this.teams[tid].members.push(pid);
    }

    removePlayerFromTeam(tid, pid) {
        if (this.teams[tid] === undefined) throw new Error("Team not found.");
        if (!this.teams[tid].members.includes(pid)) throw new Error("Player is not in this team.");
        if (this.started) throw new Error("Cannot modify teams after tournament has started.");
        if (this.teams[tid].members.length <= 2) throw new Error("Team must have at least 2 members (cannot remove).");

        this.teams[tid].members = this.teams[tid].members.filter(id => id !== pid);
    }

    disqualifyTeam(tid) {
        if (this.teams[tid] === undefined) throw new Error("Team not found.");
        if (this.teams[tid].status !== "ACTIVE") throw new Error("Team is not active.");
        
        this.teams[tid].status = "DISQUALIFIED";
    }

    // --- Module 3: Match ---
    scheduleMatch(mid, tid1, tid2, stime) {
        if (this.matches[mid] !== undefined) throw new Error("Match ID already exists.");
        if (this.teams[tid1] === undefined || this.teams[tid2] === undefined) throw new Error("One or both teams not found.");
        if (tid1 === tid2) throw new Error("Teams must be different.");
        if (this.teams[tid1].status !== "ACTIVE" || this.teams[tid2].status !== "ACTIVE") throw new Error("Both teams must be active.");
        if (this.teams[tid1].members.length < 2 || this.teams[tid2].members.length < 2) throw new Error("Both teams must have at least 2 members.");
        if (!this.started) throw new Error("Tournament has not started.");
        if (stime.trim().length === 0) throw new Error("Scheduled time cannot be empty.");

        this.matches[mid] = {
            matchID: mid,
            team1: tid1,
            team2: tid2,
            winner: null,
            status: "SCHEDULED",
            scheduledTime: stime
        };
    }

    startMatch(mid) {
        if (this.matches[mid] === undefined) throw new Error("Match not found.");
        if (this.matches[mid].status !== "SCHEDULED") throw new Error("Match is not scheduled.");

        this.matches[mid].status = "ONGOING";
    }

    recordResult(mid, winnerID) {
        if (this.matches[mid] === undefined) throw new Error("Match not found.");
        if (this.matches[mid].status !== "ONGOING") throw new Error("Match is not ongoing.");
        
        let match = this.matches[mid];
        if (winnerID !== match.team1 && winnerID !== match.team2) throw new Error("Winner must be one of the participating teams.");

        let loserID = winnerID === match.team1 ? match.team2 : match.team1;

        match.winner = winnerID;
        match.status = "COMPLETED";

        this.teams[winnerID].wins += 1;
        this.teams[loserID].status = "ELIMINATED";
    }

    cancelMatch(mid) {
        if (this.matches[mid] === undefined) throw new Error("Match not found.");
        if (this.matches[mid].status !== "SCHEDULED") throw new Error("Match is not scheduled.");

        this.matches[mid].status = "CANCELLED";
    }

    // --- Module 4: Bracket ---
    generateBracket(bid) {
        if (this.bracket !== null) throw new Error("Bracket already generated.");
        if (this.started) throw new Error("Tournament already started.");
        
        let activeTeams = Object.keys(this.teams).filter(tid => this.teams[tid].status === "ACTIVE");
        if (activeTeams.length < 2) throw new Error("At least 2 active teams required.");
        
        for (let tid of activeTeams) {
            if (this.teams[tid].members.length < 2) throw new Error(`Team ${this.teams[tid].teamName} has less than 2 members.`);
        }

        // Shuffle teams for random seeding
        for (let i = activeTeams.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [activeTeams[i], activeTeams[j]] = [activeTeams[j], activeTeams[i]];
        }

        this.bracket = {
            bracketID: bid,
            currentRound: 1,
            rounds: { 1: {} },
            teams: activeTeams
        };
        this.started = true;

        // Auto-generate first round matches
        this._autoGenerateRoundMatches();
    }

    // Auto-generate matches for the current round from active teams
    _autoGenerateRoundMatches() {
        let activeTeams = Object.keys(this.teams).filter(tid => this.teams[tid].status === "ACTIVE");
        
        // Shuffle
        for (let i = activeTeams.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [activeTeams[i], activeTeams[j]] = [activeTeams[j], activeTeams[i]];
        }

        let round = this.bracket ? this.bracket.currentRound : 1;
        let matchCount = 0;

        for (let i = 0; i + 1 < activeTeams.length; i += 2) {
            matchCount++;
            let mid = `R${round}-M${matchCount}`;
            let now = new Date();
            now.setMinutes(now.getMinutes() + matchCount * 30);
            this.scheduleMatch(mid, activeTeams[i], activeTeams[i + 1], now.toISOString());
        }

        return matchCount;
    }

    advanceWinner(mid) {
        if (this.bracket === null) throw new Error("Bracket not generated.");
        if (this.matches[mid] === undefined) throw new Error("Match not found.");
        if (this.matches[mid].status !== "COMPLETED") throw new Error("Match is not completed.");
        if (this.matches[mid].winner === null) throw new Error("Match has no winner.");

        // Check if all matches in current round are completed
        let pendingMatches = Object.values(this.matches).filter(m => 
            m.status === 'SCHEDULED' || m.status === 'ONGOING'
        );

        // If no pending matches and 2+ active teams, auto-generate next round
        if (pendingMatches.length === 0) {
            let activeTeams = Object.keys(this.teams).filter(tid => this.teams[tid].status === "ACTIVE");
            if (activeTeams.length >= 2) {
                let nr = this.bracket.currentRound + 1;
                this.bracket.rounds[nr] = {};
                this.bracket.currentRound = nr;
                this._autoGenerateRoundMatches();
            }
        }
    }

    // --- Module 5: Prize ---
    addPrize(pid, pt, val) {
        if (this.prizes[pid] !== undefined) throw new Error("Prize ID already exists.");
        if (val < 0) throw new Error("Value cannot be negative.");

        this.prizes[pid] = {
            prizeID: pid,
            ptype: pt,
            value: parseFloat(val),
            winner: null
        };
    }

    assignPrizeToWinner(pid, winnerID) {
        if (this.prizes[pid] === undefined) throw new Error("Prize not found.");
        if (this.prizes[pid].winner !== null) throw new Error("Prize already assigned.");
        if (this.teams[winnerID] === undefined) throw new Error("Team not found.");
        if (this.bracket === null) throw new Error("Bracket not generated.");
        
        let activeTeams = Object.keys(this.teams).filter(tid => this.teams[tid].status === "ACTIVE");
        if (activeTeams.length !== 1) throw new Error("There must be exactly one active team left to assign a prize.");

        this.prizes[pid].winner = winnerID;
    }

    // --- Persistence ---
    save() {
        const data = {
            players: this.players,
            teams: this.teams,
            matches: this.matches,
            bracket: this.bracket,
            prizes: this.prizes,
            started: this.started,
            ended: this.ended
        };
        localStorage.setItem('nextourney_state', JSON.stringify(data));
    }

    load() {
        const raw = localStorage.getItem('nextourney_state');
        if (!raw) return false;
        try {
            const data = JSON.parse(raw);
            this.players = data.players || {};
            this.teams = data.teams || {};
            this.matches = data.matches || {};
            this.bracket = data.bracket || null;
            this.prizes = data.prizes || {};
            this.started = data.started || false;
            this.ended = data.ended || false;
            return true;
        } catch (e) {
            console.warn('Failed to load saved state:', e);
            return false;
        }
    }

    reset() {
        this.players = {};
        this.teams = {};
        this.matches = {};
        this.bracket = null;
        this.prizes = {};
        this.started = false;
        this.ended = false;
        localStorage.removeItem('nextourney_state');
    }
}


// ==========================================
// UI Controller
// ==========================================
const appState = new TournamentState();

// Utility: Toast Notifications
function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    
    setTimeout(() => {
        toast.style.animation = 'fadeOut 0.3s forwards';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// Navigation
document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
        
        const target = e.currentTarget.dataset.target;
        e.currentTarget.classList.add('active');
        document.getElementById(`view-${target}`).classList.add('active');
        
        const titleMap = {
            dashboard: 'Dashboard', players: 'Player Management', teams: 'Team Management',
            matches: 'Match Schedule', bracket: 'Tournament Bracket', prizes: 'Prize Pool'
        };
        document.getElementById('page-title').textContent = titleMap[target];
        
        refreshUI();
    });
});

// Start Tournament Button
document.getElementById('btn-start-tournament').addEventListener('click', () => {
    if (!confirm('Start the tournament? Once started, teams can no longer be created or modified.')) return;
    try {
        appState.generateBracket('B01');
        appState.save();
        showToast('Tournament has started successfully!');
        refreshUI();
    } catch (e) {
        showToast(e.message, 'error');
    }
});

document.getElementById('btn-generate-bracket').addEventListener('click', () => {
    if (!confirm('Generate bracket and start the tournament?')) return;
    try {
        appState.generateBracket('B01');
        appState.save();
        showToast('Bracket generated. Tournament Started!');
        refreshUI();
    } catch (e) {
        showToast(e.message, 'error');
    }
});

// Auto-Generate Matches: pairs all active teams into matches for the current round
document.getElementById('btn-auto-matches').addEventListener('click', () => {
    try {
        if (!appState.started) throw new Error('Tournament has not started yet.');
        
        let activeTeams = Object.keys(appState.teams).filter(tid => appState.teams[tid].status === 'ACTIVE');
        if (activeTeams.length < 2) throw new Error('Not enough active teams to generate matches.');
        
        // Check if there are already unfinished matches
        let pending = Object.values(appState.matches).filter(m => m.status === 'SCHEDULED' || m.status === 'ONGOING');
        if (pending.length > 0) throw new Error('Finish or cancel existing matches first.');
        
        // Shuffle teams for random pairing
        for (let i = activeTeams.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [activeTeams[i], activeTeams[j]] = [activeTeams[j], activeTeams[i]];
        }
        
        let round = appState.bracket ? appState.bracket.currentRound : 1;
        let matchCount = 0;
        
        for (let i = 0; i + 1 < activeTeams.length; i += 2) {
            matchCount++;
            let mid = `R${round}-M${matchCount}`;
            let now = new Date();
            now.setMinutes(now.getMinutes() + matchCount * 30);
            appState.scheduleMatch(mid, activeTeams[i], activeTeams[i + 1], now.toISOString());
        }
        
        // If odd number of teams, the last one gets a bye (auto-advance)
        if (activeTeams.length % 2 !== 0) {
            let byeTeam = activeTeams[activeTeams.length - 1];
            showToast(`${appState.teams[byeTeam].teamName} gets a BYE (auto-advances).`, 'success');
        }
        
        appState.save();
        showToast(`${matchCount} match(es) auto-generated for Round ${round}!`);
        refreshUI();
    } catch (e) {
        showToast(e.message, 'error');
    }
});

// Simulate Tournament: runs through all rounds automatically with random winners
let simulationRunning = false;
document.getElementById('btn-simulate').addEventListener('click', async () => {
    try {
        if (!appState.started) throw new Error('Tournament has not started yet.');
        if (simulationRunning) throw new Error('Simulation already in progress.');
        
        simulationRunning = true;
        document.getElementById('btn-simulate').disabled = true;
        document.getElementById('btn-simulate').textContent = '⏳ Simulating...';
        
        const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));
        
        let activeTeams = Object.keys(appState.teams).filter(tid => appState.teams[tid].status === 'ACTIVE');
        
        while (activeTeams.length > 1) {
            // Cancel any existing pending matches first
            for (let mid in appState.matches) {
                if (appState.matches[mid].status === 'SCHEDULED') {
                    appState.cancelMatch(mid);
                }
            }
            
            // Shuffle for random pairing
            for (let i = activeTeams.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [activeTeams[i], activeTeams[j]] = [activeTeams[j], activeTeams[i]];
            }
            
            let round = appState.bracket ? appState.bracket.currentRound : 1;
            let matchCount = 0;
            let roundMatches = [];
            
            // Generate matches for this round
            for (let i = 0; i + 1 < activeTeams.length; i += 2) {
                matchCount++;
                let mid = `SIM-R${round}-M${matchCount}`;
                let now = new Date();
                appState.scheduleMatch(mid, activeTeams[i], activeTeams[i + 1], now.toISOString());
                roundMatches.push(mid);
            }
            
            appState.save();
            refreshUI();
            await delay(800);
            
            // Play each match with random winner
            for (let mid of roundMatches) {
                appState.startMatch(mid);
                refreshUI();
                await delay(500);
                
                let match = appState.matches[mid];
                let winner = Math.random() < 0.5 ? match.team1 : match.team2;
                appState.recordResult(mid, winner);
                appState.advanceWinner(mid);
                
                showToast(`🏆 ${appState.teams[winner].teamName} wins!`, 'success');
                appState.save();
                refreshUI();
                await delay(600);
            }
            
            // Refresh active teams for next round
            activeTeams = Object.keys(appState.teams).filter(tid => appState.teams[tid].status === 'ACTIVE');
        }
        
        if (activeTeams.length === 1) {
            showToast(`🎉 ${appState.teams[activeTeams[0]].teamName} is the CHAMPION!`, 'success');
        }
        
        simulationRunning = false;
        appState.save();
        refreshUI();
    } catch (e) {
        simulationRunning = false;
        refreshUI();
        showToast(e.message, 'error');
    }
});


// Form Handlers
document.getElementById('form-register-player').addEventListener('submit', (e) => {
    e.preventDefault();
    try {
        appState.registerPlayer(document.getElementById('pid').value, document.getElementById('pname').value);
        appState.save();
        showToast('Player registered successfully.');
        e.target.reset();
        refreshUI();
    } catch (error) { showToast(error.message, 'error'); }
});

document.getElementById('form-create-team').addEventListener('submit', (e) => {
    e.preventDefault();
    try {
        appState.createTeam(document.getElementById('tid').value, document.getElementById('tname').value);
        appState.save();
        showToast('Team created successfully.');
        e.target.reset();
        refreshUI();
    } catch (error) { showToast(error.message, 'error'); }
});

document.getElementById('form-add-member').addEventListener('submit', (e) => {
    e.preventDefault();
    try {
        appState.addPlayerToTeam(document.getElementById('member-tid').value, document.getElementById('member-pid').value);
        appState.save();
        showToast('Player added to team.');
        refreshUI();
    } catch (error) { showToast(error.message, 'error'); }
});

document.getElementById('form-schedule-match').addEventListener('submit', (e) => {
    e.preventDefault();
    try {
        appState.scheduleMatch(
            document.getElementById('mid').value,
            document.getElementById('match-tid1').value,
            document.getElementById('match-tid2').value,
            document.getElementById('match-time').value
        );
        appState.save();
        showToast('Match scheduled.');
        e.target.reset();
        refreshUI();
    } catch (error) { showToast(error.message, 'error'); }
});

document.getElementById('form-add-prize').addEventListener('submit', (e) => {
    e.preventDefault();
    try {
        appState.addPrize(
            document.getElementById('prid').value,
            document.getElementById('pr-type').value,
            document.getElementById('pr-value').value
        );
        appState.save();
        showToast('Prize added.');
        e.target.reset();
        refreshUI();
    } catch (error) { showToast(error.message, 'error'); }
});

// Global Window Functions for inline onclicks (actions)
window.removePlayer = (pid) => {
    if (!confirm(`Are you sure you want to remove player "${appState.players[pid]?.name || pid}"? This action cannot be undone.`)) return;
    try { appState.removePlayer(pid); appState.save(); showToast('Player removed.'); refreshUI(); }
    catch (e) { showToast(e.message, 'error'); }
};

window.disqualifyTeam = (tid) => {
    if (!confirm(`Are you sure you want to disqualify team "${appState.teams[tid]?.teamName || tid}"? This action cannot be undone.`)) return;
    try { appState.disqualifyTeam(tid); appState.save(); showToast('Team disqualified.'); refreshUI(); }
    catch (e) { showToast(e.message, 'error'); }
};

window.openMatchControl = (mid) => {
    const modal = document.getElementById('modal-match-control');
    const body = document.getElementById('modal-match-body');
    const match = appState.matches[mid];
    
    document.getElementById('modal-match-title').textContent = `Manage Match: ${mid}`;
    
    let html = `<p><strong>${appState.teams[match.team1].teamName}</strong> vs <strong>${appState.teams[match.team2].teamName}</strong></p><br>`;
    
    if (match.status === 'SCHEDULED') {
        html += `<button class="btn primary-btn w-100 mb-2" onclick="startMatch('${mid}')">Start Match</button>`;
        html += `<button class="btn danger-btn w-100" onclick="cancelMatch('${mid}')">Cancel Match</button>`;
    } else if (match.status === 'ONGOING') {
        html += `<button class="btn success-btn w-100 mb-2" style="background:var(--success);color:white;border:none;" onclick="recordResult('${mid}', '${match.team1}')">${appState.teams[match.team1].teamName} Wins</button>`;
        html += `<button class="btn success-btn w-100" style="background:var(--success);color:white;border:none;margin-top:10px" onclick="recordResult('${mid}', '${match.team2}')">${appState.teams[match.team2].teamName} Wins</button>`;
    } else {
        html += `<p>Match is ${match.status}</p>`;
    }
    
    body.innerHTML = html;
    modal.classList.add('show');
};

window.startMatch = (mid) => {
    try { appState.startMatch(mid); appState.save(); showToast('Match started.'); document.getElementById('modal-match-control').classList.remove('show'); refreshUI(); }
    catch (e) { showToast(e.message, 'error'); }
};

window.cancelMatch = (mid) => {
    if (!confirm('Are you sure you want to cancel this match? This action cannot be undone.')) return;
    try { appState.cancelMatch(mid); appState.save(); showToast('Match cancelled.'); document.getElementById('modal-match-control').classList.remove('show'); refreshUI(); }
    catch (e) { showToast(e.message, 'error'); }
};

window.recordResult = (mid, winnerID) => {
    try { 
        appState.recordResult(mid, winnerID); 
        appState.advanceWinner(mid);
        appState.save();
        showToast(`Result recorded! ${appState.teams[winnerID].teamName} wins!`); 
        document.getElementById('modal-match-control').classList.remove('show'); 
        refreshUI(); 
    }
    catch (e) { showToast(e.message, 'error'); }
};

window.assignPrize = (pid) => {
    try {
        let activeTeams = Object.keys(appState.teams).filter(tid => appState.teams[tid].status === "ACTIVE");
        if (activeTeams.length !== 1) throw new Error("Cannot assign prize yet. Wait until 1 active team remains.");
        appState.assignPrizeToWinner(pid, activeTeams[0]);
        appState.save();
        showToast('Prize assigned to winner!');
        refreshUI();
    } catch(e) { showToast(e.message, 'error'); }
}

window.resetTournament = () => {
    if (!confirm('Reset tournament? This will clear all matches, brackets, and prizes but keep your players and teams.')) return;
    // Keep players and teams, reset everything else
    appState.matches = {};
    appState.bracket = null;
    appState.prizes = {};
    appState.started = false;
    appState.ended = false;
    // Restore all teams to ACTIVE and reset wins
    for (let tid in appState.teams) {
        appState.teams[tid].status = 'ACTIVE';
        appState.teams[tid].wins = 0;
    }
    // Reset player W/L records
    for (let pid in appState.players) {
        appState.players[pid].wins = 0;
        appState.players[pid].losses = 0;
    }
    appState.save();
    showToast('Tournament reset! Players and teams preserved.');
    refreshUI();
}

window.endTournament = () => {
    if (!confirm('End the tournament now? This will cancel all pending matches and finalize results.')) return;
    try {
        // Cancel all pending/ongoing matches
        for (let mid in appState.matches) {
            if (appState.matches[mid].status === 'SCHEDULED') {
                appState.matches[mid].status = 'CANCELLED';
            }
            if (appState.matches[mid].status === 'ONGOING') {
                appState.matches[mid].status = 'CANCELLED';
            }
        }

        // Mark tournament as ended
        appState.ended = true;
        appState.started = false;
        appState.save();

        let activeTeams = Object.keys(appState.teams).filter(tid => appState.teams[tid].status === 'ACTIVE');
        if (activeTeams.length === 1) {
            showToast(`🎉 Tournament ended! Champion: ${appState.teams[activeTeams[0]].teamName}`, 'success');
        } else {
            showToast('Tournament has been ended.', 'success');
        }
        refreshUI();
    } catch (e) {
        showToast(e.message, 'error');
    }
}

document.querySelector('.close-modal').addEventListener('click', () => {
    document.getElementById('modal-match-control').classList.remove('show');
});


// Core Refresh Function
function refreshUI() {
    // Top Stats & Status
    document.getElementById('stat-players').textContent = Object.keys(appState.players).length;
    document.getElementById('stat-teams').textContent = Object.keys(appState.teams).filter(t => appState.teams[t].status === 'ACTIVE').length;
    document.getElementById('stat-matches').textContent = Object.keys(appState.matches).length;
    
    let totalPrize = Object.values(appState.prizes).reduce((sum, p) => sum + p.value, 0);
    document.getElementById('stat-prize').textContent = `$${totalPrize.toFixed(2)}`;

    const statusEl = document.getElementById('sidebar-status');
    const btnStart = document.getElementById('btn-start-tournament');
    // Auto-match and simulate button state
    const btnAutoMatches = document.getElementById('btn-auto-matches');
    const btnSimulate = document.getElementById('btn-simulate');

    const btnEnd = document.getElementById('btn-end-tournament');

    if (appState.started) {
        statusEl.innerHTML = `<div class="status-indicator active"></div><span>In Progress</span>`;
        btnStart.classList.add('disabled');
        btnStart.disabled = true;
        btnStart.style.display = 'none';
        btnEnd.style.display = 'inline-flex';

        let activeTeamCount = Object.keys(appState.teams).filter(tid => appState.teams[tid].status === 'ACTIVE').length;
        let pendingMatches = Object.values(appState.matches).filter(m => m.status === 'SCHEDULED' || m.status === 'ONGOING').length;
        
        // Enable auto-match if no pending matches and 2+ active teams
        if (activeTeamCount >= 2 && pendingMatches === 0) {
            btnAutoMatches.disabled = false;
        } else {
            btnAutoMatches.disabled = true;
        }
        
        // Enable simulate if 2+ active teams
        if (activeTeamCount >= 2 && !simulationRunning) {
            btnSimulate.disabled = false;
            btnSimulate.textContent = '⚡ Simulate Tournament';
        } else {
            btnSimulate.disabled = true;
            if (activeTeamCount <= 1 && !simulationRunning) {
                btnSimulate.textContent = '✅ Complete';
            }
        }
    } else {
        btnEnd.style.display = 'none';
        btnStart.style.display = 'inline-flex';
        
        if (appState.ended) {
            let activeTeams = Object.keys(appState.teams).filter(tid => appState.teams[tid].status === 'ACTIVE');
            if (activeTeams.length === 1) {
                statusEl.innerHTML = `<div class="status-indicator" style="background:var(--primary);box-shadow:0 0 10px var(--primary)"></div><span>Ended — Champion: ${appState.teams[activeTeams[0]].teamName}</span>`;
            } else {
                statusEl.innerHTML = `<div class="status-indicator" style="background:var(--text-muted);box-shadow:none"></div><span>Ended</span>`;
            }
            btnStart.classList.add('disabled');
            btnStart.disabled = true;
        } else {
            statusEl.innerHTML = `<div class="status-indicator"></div><span>Not Started</span>`;
            // enable start button if teams >= 2
            let activeT = Object.values(appState.teams).filter(t => t.status === 'ACTIVE' && t.members.length >= 2);
            if (activeT.length >= 2) {
                btnStart.classList.remove('disabled');
                btnStart.disabled = false;
            } else {
                btnStart.classList.add('disabled');
                btnStart.disabled = true;
            }
        }
        btnAutoMatches.disabled = true;
        btnSimulate.disabled = true;
    }

    // Update Dropdowns
    const tSelects = ['member-tid', 'match-tid1', 'match-tid2'];
    const pSelect = document.getElementById('member-pid');
    
    let tOpts = '<option value="">Select Team</option>';
    for (let t in appState.teams) {
        if(appState.teams[t].status === 'ACTIVE')
            tOpts += `<option value="${t}">${appState.teams[t].teamName} (${t})</option>`;
    }
    tSelects.forEach(id => document.getElementById(id).innerHTML = tOpts);

    let pOpts = '<option value="">Select Player</option>';
    for (let p in appState.players) {
        pOpts += `<option value="${p}">${appState.players[p].name} (${p})</option>`;
    }
    pSelect.innerHTML = pOpts;

    // Render Lists
    renderPlayersList();
    renderTeamsList();
    renderMatchesList();
    renderBracket();
    renderPrizesList();
}

function renderPlayersList() {
    const list = document.getElementById('players-list');
    list.innerHTML = '';
    if (Object.keys(appState.players).length === 0) {
        list.innerHTML = '<p class="empty-state">No players registered yet.</p>';
        return;
    }
    for (let p in appState.players) {
        const player = appState.players[p];
        list.innerHTML += `
            <div class="list-item">
                <div class="item-details">
                    <h4>${player.name} <span class="badge" style="background:transparent;border:1px solid var(--border)">${player.playerID}</span></h4>
                    <p>Wins: ${player.wins} | Losses: ${player.losses}</p>
                </div>
                <div class="item-actions">
                    <button class="btn danger-btn" onclick="removePlayer('${player.playerID}')">Remove</button>
                </div>
            </div>
        `;
    }
}

function renderTeamsList() {
    const list = document.getElementById('teams-list');
    list.innerHTML = '';
    if (Object.keys(appState.teams).length === 0) {
        list.innerHTML = '<p class="empty-state">No teams created yet.</p>';
        return;
    }
    for (let t in appState.teams) {
        const team = appState.teams[t];
        const memNames = team.members.map(pid => appState.players[pid]?.name || pid).join(', ') || 'No members';
        list.innerHTML += `
            <div class="list-item">
                <div class="item-details">
                    <h4>${team.teamName} <span class="badge ${team.status.toLowerCase()}">${team.status}</span></h4>
                    <p>ID: ${team.teamID} | Wins: ${team.wins} | Members: ${team.members.length}</p>
                    <p style="font-size: 0.75rem; color: var(--primary); margin-top: 4px;">[ ${memNames} ]</p>
                </div>
                <div class="item-actions">
                    ${team.status === 'ACTIVE' ? `<button class="btn danger-btn" onclick="disqualifyTeam('${team.teamID}')">Disqualify</button>` : ''}
                </div>
            </div>
        `;
    }
}

function renderMatchesList() {
    const list = document.getElementById('matches-list');
    list.innerHTML = '';
    if (Object.keys(appState.matches).length === 0) {
        list.innerHTML = '<p class="empty-state">No matches scheduled.</p>';
        return;
    }
    for (let m in appState.matches) {
        const match = appState.matches[m];
        const t1 = appState.teams[match.team1]?.teamName || match.team1;
        const t2 = appState.teams[match.team2]?.teamName || match.team2;
        list.innerHTML += `
            <div class="list-item">
                <div class="item-details">
                    <h4>${t1} vs ${t2} <span class="badge ${match.status.toLowerCase()}">${match.status}</span></h4>
                    <p>ID: ${match.matchID} | Time: ${new Date(match.scheduledTime).toLocaleString()}</p>
                    ${match.winner ? `<p style="color:var(--success); font-weight:bold; margin-top:5px;">Winner: ${appState.teams[match.winner].teamName}</p>` : ''}
                </div>
                <div class="item-actions">
                    <button class="btn secondary-btn" onclick="openMatchControl('${match.matchID}')">Manage</button>
                </div>
            </div>
        `;
    }
}

function renderBracket() {
    const container = document.getElementById('bracket-container');
    if (!appState.bracket) {
        container.innerHTML = '<div class="empty-state">Bracket not generated yet. Ensure tournament has started and teams are ready.</div>';
        return;
    }
    
    // Very simplified bracket view grouping by matches
    container.innerHTML = '';
    const round = document.createElement('div');
    round.className = 'bracket-round';
    
    if(Object.keys(appState.matches).length === 0){
        round.innerHTML = `<div class="empty-state">Schedule matches to populate bracket.</div>`;
    }

    for (let m in appState.matches) {
        const match = appState.matches[m];
        if (match.status === 'CANCELLED') continue;

        const t1 = appState.teams[match.team1];
        const t2 = appState.teams[match.team2];
        const t1Name = t1 ? t1.teamName : (match.team1 || 'Unknown');
        const t2Name = t2 ? t2.teamName : (match.team2 || 'Unknown');
        const isT1Winner = match.winner === match.team1;
        const isT2Winner = match.winner === match.team2;

        round.innerHTML += `
            <div class="match-node">
                <div class="match-team ${isT1Winner ? 'winner' : ''} ${match.winner && !isT1Winner ? 'loser' : ''}">
                    <span>${t1Name}</span>
                    <span>${isT1Winner ? '🏆' : ''}</span>
                </div>
                <div class="match-team ${isT2Winner ? 'winner' : ''} ${match.winner && !isT2Winner ? 'loser' : ''}">
                    <span>${t2Name}</span>
                    <span>${isT2Winner ? '🏆' : ''}</span>
                </div>
            </div>
        `;
    }
    container.appendChild(round);
}

function renderPrizesList() {
    const list = document.getElementById('prizes-list');
    list.innerHTML = '';
    if (Object.keys(appState.prizes).length === 0) {
        list.innerHTML = '<p class="empty-state">No prizes added.</p>';
        return;
    }
    for (let p in appState.prizes) {
        const prize = appState.prizes[p];
        list.innerHTML += `
            <div class="list-item">
                <div class="item-details">
                    <h4>${prize.ptype} ($${prize.value})</h4>
                    <p>ID: ${prize.prizeID}</p>
                    ${prize.winner ? `<p style="color:var(--success);font-weight:bold;">Awarded to: ${appState.teams[prize.winner].teamName}</p>` : ''}
                </div>
                <div class="item-actions">
                    ${!prize.winner && appState.started ? `<button class="btn success-btn" style="background:var(--success);color:white;border:none;" onclick="assignPrize('${prize.prizeID}')">Assign to Winner</button>` : ''}
                </div>
            </div>
        `;
    }
}

// Init — Load saved state if available
if (appState.load()) {
    console.log('✅ Tournament state restored from localStorage');
    showToast('Previous session restored.', 'success');
}
refreshUI();
