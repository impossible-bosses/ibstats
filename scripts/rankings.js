function statFunctionKillTime(replay, playerIndex, boss)
{
	return replayGetBossKillTime(replay, boss);
}

function bossRate(replay, i, boss, field, scale = 1)
{
    const record = replay.bosses[boss];
    const seconds = record && "activeSeconds" in record ? record.activeSeconds : replayGetBossKillTime(replay, boss);
    const value = replay.players[i].statsBoss[boss]?.[field];
    return seconds > 0 && Number.isFinite(value) ? value * scale / seconds : null;
}

function statFunctionDps(r,i,b) { return bossRate(r,i,b,"dmg"); }
function statFunctionHps(r,i,b) { return bossRate(r,i,b,"hl"); }
function statFunctionDegen(r,i,b) { return r.players[i].statsBoss[b]?.degen ?? null; }
function statFunctionDegenPerSec(r,i,b) { return bossRate(r,i,b,"degen"); }
function statFunctionDeaths(r,i,b) { return r.players[i].statsBoss[b]?.deaths ?? null; }
function statFunctionAddKills(r,i,b) { return r.players[i].statsBoss[b]?.addKills ?? null; }
function statFunctionAddKillsPerMin(r,i,b) { return bossRate(r,i,b,"addKills",60); }

function getTopDifficultyStats(replaysDescending, players, boss, c, statFunction, descending)
{
	let difficultyStats = {};
	for (const d in DIFFICULTY) {
		difficultyStats[DIFFICULTY[d]] = [];
	}

	for (let i = 0; i < replaysDescending.length; i++) {
		const replay = replaysDescending[i];
		if (replay.bossKills == null || (replay.bosses[boss]?.activeSeconds !== undefined && replay.bosses[boss].killTime == null)) {
			continue;
		}
		if (!isBossInDifficulty(boss, replay.difficulty)) {
			continue;
		}
		if (players == null) {
			const value = statFunction(replay, null, boss);
			if (value != null) {
				difficultyStats[replay.difficulty].push({
					replayId: replay.id,
					playedOn: replay.playedOn,
					value: value
				});
			}
		} else {
			for (let j = 0; j < replay.players.length; j++) {
				const playerData = replay.players[j];
				if (c !== null && playerData.class !== c) {
					continue;
				}
				const value = statFunction(replay, j, boss);
				if (value != null) {
					difficultyStats[replay.difficulty].push({
						replayId: replay.id,
						playedOn: replay.playedOn,
						value: value,
						player: getPlayerFromAlias(players, playerData.name),
						class: playerData.class
					});
				}
			}
		}
	}

	for (const d in DIFFICULTY) {
		difficultyStats[DIFFICULTY[d]].sort(function(s1, s2) {
			if (s1.value == s2.value) {
				return s1.playedOn - s2.playedOn;
			}
			if (descending) {
				return s2.value - s1.value;
			}
			else {
				return s1.value - s2.value;
			}
		});
	}

	return difficultyStats;
}