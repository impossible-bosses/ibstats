const assert = require('node:assert/strict');
const {parseWc3StatsReplayData: parse} = require('../scripts/replay');
const original = require('./fixtures/salgeras1.json');

function campaign(flag, difficulty = 'Hard') {
    const replay = structuredClone(original);
    const game = replay.body.data.game;
    game.map = 'IB_1.13.1_R71_NORMAL_TEST.w3x';
    for (const [stock, replacement] of [['Brute', 'Wind'], ['Ancient', 'Sylvanas']]) {
        for (const event of game.events) if (event.args[0] === stock) event.args[0] = replacement;
        // Older builds also emitted the stock kill without starting that boss.
        const kill = game.events.find(event => event.args[0] === replacement && event.event.eventName === 'bossKill');
        game.events.push({...kill, args: [stock]});
    }
    for (const player of game.players) {
        player.flags = flag ? [flag] : [];
        Object.assign(player.variables, {
            ibCampaignRules: '11', difficulty, continues: 'yes',
            sylvanasDeaths: 0, windDeaths: 0, ilgynothDamage: 1234, ilgynothDeaths: 0,
        });
    }
    game.events.sort((a, b) => a.time - b.time);
    return replay;
}
function add(replay, name, eventName, time) {
    replay.body.data.game.events.push({args: [name], event: {eventName}, time});
}

const failed = campaign('loser');
add(failed, 'Ilgynoth', 'bossEngage', 3630);
add(failed, 'Ilgynoth', 'bossWipe', 3750);
const defeat = parse(failed);
assert.equal(defeat.win, false);
assert.equal(defeat.incomplete, false);
assert.equal(defeat.baseClear.confirmed, true);
assert.equal(defeat.bossKills, 10);
assert.equal(defeat.maxBosses, 11);
assert.equal(defeat.bosses.brute.killTime, null);
assert.equal(defeat.extensionData.bosses.ilgynoth.players[0].stats.dmg, 1234);
assert.equal(defeat.extensionData.bosses.ilgynoth.wipeTimes.length, 1);
assert.equal(defeat.players[0].bossKills, 10);
assert.equal(defeat.totalWipes, 2);

const success = campaign('winner');
add(success, 'Ilgynoth', 'bossEngage', 3630);
add(success, 'Ilgynoth', 'bossWipe', 3690);
add(success, 'Ilgynoth', 'bossEngage', 3730);
add(success, 'Ilgynoth', 'bossKill', 3750);
const victory = parse(success);
assert.equal(victory.win, true);
assert.equal(victory.bossKills, 11);
assert.equal(victory.maxBosses, 11);

const exitBeforeBoss = parse(campaign(null));
assert.equal(exitBeforeBoss.win, false);
assert.equal(exitBeforeBoss.incomplete, true);
assert.equal(exitBeforeBoss.bossKills, 10);
assert.equal(parse(campaign('winner', 'Normal')).win, true);
assert.equal(parse(campaign('winner', 'Normal')).bossKills, 10);

const continued = campaign('winner', 'Normal');
continued.body.data.game.events.splice(1, 0,
    {args: ['Fire'], event: {eventName: 'bossWipe'}, time: 330},
    {args: ['Fire'], event: {eventName: 'bossEngage'}, time: 360});
const retry = parse(continued);
assert.equal(retry.remakeData, false);
assert.deepEqual(retry.bosses.fire.wipeTimes, [330]);
assert.deepEqual(retry.bosses.fire.startTimes, [300, 360]);
assert.equal(retry.bossKills, 10);

function releasedCampaign(flag, difficulty) {
    const replay = campaign(flag, difficulty);
    const game = replay.body.data.game;
    game.map = 'Impossible.Bosses.v1.13.2.w3x';
    for (const player of game.players) delete player.variables.ibCampaignRules;
    return replay;
}

const releasedHardExit = parse(releasedCampaign(null, 'Hard'));
assert.equal(releasedHardExit.win, false);
assert.equal(releasedHardExit.incomplete, true);
assert.equal(releasedHardExit.bossKills, 10);
assert.equal(releasedHardExit.maxBosses, 11);

const releasedHardWipe = releasedCampaign('loser', 'Hard');
add(releasedHardWipe, 'Ilgynoth', 'bossEngage', 3630);
add(releasedHardWipe, 'Ilgynoth', 'bossWipe', 3750);
assert.equal(parse(releasedHardWipe).bossKills, 10);
assert.equal(parse(releasedHardWipe).win, false);
assert.equal(parse(releasedHardWipe).incomplete, false);

const releasedHardWin = releasedCampaign('winner', 'Hard');
add(releasedHardWin, 'Ilgynoth', 'bossEngage', 3630);
add(releasedHardWin, 'Ilgynoth', 'bossKill', 3750);
assert.equal(parse(releasedHardWin).bossKills, 11);
assert.equal(parse(releasedHardWin).win, true);
assert.equal(parse(releasedHardWin).mapVersion, 1132);
assert.equal(parse(releasedCampaign('winner', 'Normal')).bossKills, 10);
assert.equal(parse(releasedCampaign('winner', 'Normal')).win, true);

for (const [difficulty, kills] of [['Normal', 10], ['Hard', 11]]) {
    const replay = releasedCampaign('winner', difficulty);
    replay.body.data.game.map = 'Impossible.Bosses.v1.13.3.w3x';
    if (difficulty === 'Hard') {
        add(replay, 'Ilgynoth', 'bossEngage', 3630);
        add(replay, 'Ilgynoth', 'bossKill', 3750);
    }
    const result = parse(replay);
    assert.equal(result.bossKills, kills);
    assert.equal(result.mapVersion, 1133);
    assert.equal(result.win, true);
}

function architects(difficulty) {
    const replay = releasedCampaign('winner', difficulty);
    const game = replay.body.data.game;
    game.map = 'Impossible.Bosses.v1.13.5.w3x';
    for (const e of game.events) if (e.args[0] === 'Druid') e.args[0] = 'patios';
    for (const p of game.players) {
        for (const k of Object.keys(p.variables)) if (k.startsWith('druid')) delete p.variables[k];
        Object.assign(p.variables, {patiosDeaths: 0, patiosDamage: 2432, patiosHealing: 101,
            patiosHealingReceived: 202, patiosCounterhit: 2, patiosCountercast: 3,
            patiosDegen: 55, patiosAddkills: 4, patiosBosstime: 133});
    }
    return replay;
}

const duo = architects('Normal');
add(duo, 'Druid', 'bossKill', 1313);
const normalDuo = parse(duo);
assert.equal(normalDuo.mapVersion, 1135);
assert.equal(normalDuo.bossKills, 10);
assert.equal(normalDuo.bosses.druid.killTime, null);
assert.equal(normalDuo.players[0].bossKills, 10);
const bossPage = require('../scripts/htmlgen-extension-boss');
const rows = bossPage.collect([normalDuo], 'patios', 'Normal');
assert.equal(rows.length, 1);
assert.equal(rows[0].duration, 133);
assert.deepEqual(rows[0].players[0].stats, {
    dmg: 2432, deaths: 0, hl: 101, hlr: 202, degen: 55,
    counterHit: 2, counterCast: 3, addKills: 4, bossTime: 133
});
const profile = require('../scripts/htmlgen-extra-bosses');
const name = normalDuo.players[0].name;
assert.ok(profile.records([normalDuo], name, x=>x).some(r=>r.boss==='patios'));
const gaia = releasedCampaign('winner', 'Normal');
gaia.body.data.game.map = duo.body.data.game.map;
assert.ok(!profile.records([parse(gaia)], name, x=>x).some(r=>r.boss==='patios'));
const hardDuo = architects('Hard');
assert.equal(parse(hardDuo).win, false);
add(hardDuo, 'Ilgynoth', 'bossEngage', 3630);
add(hardDuo, 'Ilgynoth', 'bossKill', 3750);
assert.equal(parse(hardDuo).bossKills, 11);
const duoRetry = architects('Normal');
add(duoRetry, 'patios', 'bossWipe', 1230);
add(duoRetry, 'patios', 'bossEngage', 1240);
duoRetry.body.data.game.events.sort((a,b)=>a.time-b.time);
assert.equal(parse(duoRetry).totalWipes, normalDuo.totalWipes+1);
assert.equal(bossPage.collect([parse(duoRetry)], 'patios', 'Normal')[0].duration, 73);

const vm = require('node:vm');
const fs = require('node:fs');
const view = {document:{}, $:()=>({ready(){}})};
for (const script of ['replay','player','rankings','htmlgen-common','htmlgen-game']) {
    view.window = {};
    vm.runInNewContext(fs.readFileSync(require.resolve('../scripts/'+script), 'utf8'), view);
}
function renderGame(game) {
    return view.generateHtml({[game.id]:game}, [], game.id, true);
}
assert.match(renderGame(normalDuo), /id="patios"[\s\S]*2:13/);
assert.doesNotMatch(renderGame(parse(gaia)), /id="patios"/);
const lost = architects('Normal');
const g = lost.body.data.game;
g.events = g.events.filter(e => e.time < 1313);
for (const player of g.players) player.flags = ['loser'];
add(lost, 'patios', 'bossWipe', 1313);
const defeatDuo = parse(lost);
assert.equal(defeatDuo.bossKills, 4);
assert.match(renderGame(defeatDuo), /Wipe recorded/);

function ui(page) {
    const context = {window:{}, document:{}, $:()=>({ready(){}}), Chart:{defaults:{}}};
    for (const script of ['replay','player','rankings','htmlgen-common','htmlgen-'+page]) {
        vm.runInNewContext(fs.readFileSync(require.resolve('../scripts/'+script), 'utf8'), context);
    }
    return context;
}
const charts = ui('boss');
const leaders = ui('home');
const four = parse(hardDuo);
const before = JSON.stringify(four);
const encounters = view.displayReplay(four);
const html = renderGame(four);
for (const id of ['wind','patios','sylvanas','ilgynoth']) {
    assert.ok(html.includes('id="'+id+'"'));
    const list = [1,2,3,4].map(n => ({...encounters, id:n, playedOn:n}));
    const board = leaders.generateHtmlBoss(list, [], id);
    for (const n of [1,2,3]) assert.ok(board.includes('game?id='+n+'#'+id));
    assert.ok(!board.includes('game?id=4#'+id));
}
assert.equal(JSON.stringify(four), before);
const screenshot = structuredClone(normalDuo);
screenshot.id = 857061;
screenshot.difficulty = 'Easy';
screenshot.extensionData.bosses.wind = {recorded:true,startTimes:[10],wipeTimes:[],killTime:127,
    players:[{name:screenshot.players[0].name,stats:{dmg:1970,hl:11132.364,deaths:2}}]};
const vaelor = charts.generateHtmlAndCharts([screenshot], [], 'wind', 'Easy');
assert.equal(vaelor.charts.length,4);
const points = n => vaelor.charts[n].config.data.datasets.flatMap(d=>d.data);
assert.equal(points(0).length,1);
assert.equal(points(0)[0].x,1970/117);
assert.equal(points(1)[0].x,11132.364/117);
assert.equal(points(2).length,0);
assert.equal(charts.generateHtmlAndCharts([screenshot], [], 'wind', 'Hard').charts.length,0);
const retryView = view.displayReplay(parse(duoRetry));
assert.equal(view.statFunctionKillTime(retryView,null,'patios'),73);
assert.equal(view.statFunctionDps(retryView,0,'patios'),2432/(50+73));
assert.equal(view.statFunctionDps(view.displayReplay(defeatDuo),0,'patios'),null);

require('node:test')('refresh retries official 1.13.5 without overwriting stored games', async () => {
    const {recover} = require('../refresh');
    const id = duo.body.id;
    duo.body.processed = true;
    const stored = {1: {existing:true}};
    const results = await recover(stored, {fetchJson: async url => url.endsWith('/'+id)
        ? duo : {body:[{id, ladder:1, season:1, players:duo.body.data.game.players}]}});
    assert.deepEqual(results.report.failed, []);
    assert.deepEqual(results.data[1], stored[1]);
    assert.equal(results.data[id].extensionData.bosses.patios.killTime, 1313);
});

const browser = {window:{}};
vm.runInNewContext(fs.readFileSync(require.resolve('../scripts/replay'), 'utf8'), browser);
for (const patch of [0, 1, 2, 3, 4, 5, 6, 9, 10, 22, 100]) {
    const file = 'Impossible.Bosses.v1.13.' + patch + '.w3x';
    const id = browser.mapFileToVersion(file);
    assert.equal(browser.mapVersionToString(id), '1.13.' + patch);
    if (patch < 2) continue;
    const input = patch >= 5 ? architects('Normal') : releasedCampaign('winner','Normal');
    input.body.data.game.map = file;
    const parsed = parse(input);
    assert.equal(parsed.bossKills, 10);
    assert.equal(parsed.mapVersion, id);
    assert.equal(!!parsed.extensionData.bosses.patios, patch >= 5);
    const hardInput = structuredClone(hardDuo);
    hardInput.body.data.game.map = file;
    if (patch >= 5) assert.equal(parse(hardInput).bossKills, 11);
}
for (const suffix of ['5_DEBUG','5_MortarTimingTest','5a','10_test','99999999999999999999999']) {
    assert.equal(browser.mapFileToVersion('Impossible.Bosses.v1.13.'+suffix+'.w3x'), null);
}
assert.equal(browser.mapFileToVersion('Impossible.Bosses.v1.14.0.w3x'), null);
