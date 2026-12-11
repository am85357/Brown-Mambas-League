const DEMO = {
  teams: [
    {team_id:"T1",team_name:"Team Ankur",color:"#e87532"},
    {team_id:"T2",team_name:"Team Rajiv",color:"#277da1"},
    {team_id:"T3",team_name:"Team Ravi",color:"#6b5ca5"},
    {team_id:"T4",team_name:"Team Paris",color:"#39936d"},
    {team_id:"T5",team_name:"Team Sreesh",color:"#c44d58"},
    {team_id:"T6",team_name:"Team Zeeshan",color:"#9b7a35"}
  ],
  games: [],
  playerStats: []
};

const config = window.LEAGUE_CONFIG || {};
let leagueData = DEMO;
const $ = (id) => document.getElementById(id);
const safe = (value) => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function parseCSV(text){
  const rows=[]; let row=[], field="", quoted=false;
  for(let i=0;i<text.length;i++){
    const c=text[i], n=text[i+1];
    if(c==='"' && quoted && n==='"'){field+='"';i++;}
    else if(c==='"') quoted=!quoted;
    else if(c===',' && !quoted){row.push(field);field="";}
    else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&n==='\n')i++;row.push(field);if(row.some(x=>x.trim()!==""))rows.push(row);row=[];field="";}
    else field+=c;
  }
  row.push(field); if(row.some(x=>x.trim()!==""))rows.push(row);
  if(!rows.length)return [];
  const headers=rows.shift().map(x=>x.trim().replace(/^\uFEFF/,""));
  return rows.map(r=>Object.fromEntries(headers.map((h,i)=>[h,(r[i]??"").trim()])));
}
async function getSheet(url, fallback){
  if(!url) return fallback;
  const response=await fetch(url,{cache:"no-store"});
  if(!response.ok) throw new Error("Could not load a published spreadsheet tab.");
  return parseCSV(await response.text());
}
function number(v){const n=Number(v);return Number.isFinite(n)?n:0}
function dateLabel(date){if(!date)return "Date TBD";const d=new Date(date+"T12:00:00");return Number.isNaN(d.getTime())?date:d.toLocaleDateString(undefined,{month:"short",day:"numeric"});}
const shotKeys=['3pa','3pm','ftm','fta'];
function addShots(p,s){for(const [attempt,made] of [['3pa','3pm'],['fta','ftm']]){const x=s[attempt],y=s[made];if(x==null||y==null||String(x).trim()===''||String(y).trim()==='')continue;const A=Number(x),M=Number(y);if(!Number.isSafeInteger(A)||!Number.isSafeInteger(M)||M<0||A<M)continue;p[attempt]=(p[attempt]??0)+A;p[made]=(p[made]??0)+M;}return p;}
function shotSummary(rows){return rows.reduce(addShots,{});}
function shotPct(p,a,m){return p[a]>0?100*p[m]/p[a]:null;}
function shotValues(p){return [p['3pa'],p['3pm'],shotPct(p,'3pa','3pm'),p.ftm,p.fta,shotPct(p,'fta','ftm')].map((v,i)=>v==null?'—':i===2||i===5?v.toFixed(1)+'%':v);}
function shotCells(p){return shotValues(p).map(v=>`<td class="num">${v}</td>`).join('');}
function shotSort(p,k){return k==='3pct'?shotPct(p,'3pa','3pm')??-1:k==='ftpct'?shotPct(p,'fta','ftm')??-1:p[k]??-1;}
function shotMin(){return ({regular:10,playoffs:3,all:13})[statsPeriod];}

let statsPeriod="regular";
function regularWeeks(){const n=Number(config.regularSeasonWeeks??9);return Number.isInteger(n)&&n>=0?n:9;}
function gameType(g){const type=normalized(g.game_type);if(['playoffs','playoff','postseason'].includes(type))return 'playoffs';if(['regular season','regular','regular-season'].includes(type))return 'regular';return Number(g.week)>regularWeeks()?'playoffs':'regular';}
function phaseLabel(type){return type==='playoffs'?'Playoff Games':'Regular Season Games';}
function phaseOrder(a,b){return Number(gameType(a)==='playoffs')-Number(gameType(b)==='playoffs');}

function periodGames(period=statsPeriod){return leagueData.games.filter(g=>{const w=Number(g.week);return normalized(g.status)==="final"&&Number.isInteger(w)&&w>0&&(period==="all"||gameType(g)===period);});}
function periodStats(period=statsPeriod){const ids=new Set(periodGames(period).map(g=>g.game_id));return leagueData.playerStats.filter(s=>ids.has(s.game_id));}
function totals(period=statsPeriod){
  const map=new Map();
  periodStats(period).forEach(s=>{
    const key=(s.player_name||"").trim()+"||"+(s.team_name||"").trim();
    if(!s.player_name)return;
    if(!map.has(key))map.set(key,{player:s.player_name,team:s.team_name,games:new Set(),points:0,rebounds:0});
    const p=map.get(key);p.games.add(s.game_id);p.points+=number(s.points);p.rebounds+=number(s.rebounds);addShots(p,s);
  });
  return [...map.values()].map(p=>({...p,gp:p.games.size,ppg:p.games.size?p.points/p.games.size:0,rpg:p.games.size?p.rebounds/p.games.size:0}));
}
function renderSummary(players){
  $("team-count").textContent=leagueData.teams.length;
  $("games-played").textContent=leagueData.games.filter(g=>(g.status||"").toLowerCase()==="final").length;
  $("player-count").textContent=players.length;
}
const volunteerRoles = {ref1:"Ref 1",ref2:"Ref 2",scorekeeper:"Scorekeeper",statskeeper:"Stats Keeper"};
function volunteerForm(g){
  const filled=Object.keys(volunteerRoles).filter(k=>g[k]).length;
  return `<form class="volunteer-form" data-game="${safe(g.game_id)}"><div class="volunteer-heading"><strong>Volunteer signups</strong><span>${filled}/4 filled</span></div><div class="volunteer-fields">${Object.entries(volunteerRoles).map(([key,label])=>`<label>${label}${`<input name="${key}" value="${safe(g[key]||"")}" placeholder="Enter Name" maxlength="80" ${config.signupUrl?"":"disabled"}>`}</label>`).join("")}</div><div class="volunteer-actions"><button type="submit" ${!config.signupUrl?"disabled":""}>Save signups</button><span role="status">${config.signupUrl?"Edit or clear a name, then save.":"Signups not connected yet."}</span></div></form>`;
}
async function saveVolunteers(event){
  event.preventDefault(); const form=event.currentTarget, button=form.querySelector("button"), status=form.querySelector('[role="status"]');
  const g=leagueData.games.find(x=>x.game_id===form.dataset.game); if(!g)return;
  const names=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]).filter(([k,v])=>v!==(g[k]||"")));
  const expected=Object.fromEntries(Object.keys(names).map(k=>[k,g[k]||""]));
  if(!Object.keys(names).length){status.textContent="No changes to save.";return;}
  if(Object.keys(names).some(k=>expected[k]&&!names[k])&&!confirm("Remove the selected volunteer signup(s)?"))return;
  button.disabled=true;status.textContent="Saving…";
  try{
    const response=await fetch(config.signupUrl,{method:"POST",body:new URLSearchParams({game_id:form.dataset.game,names:JSON.stringify(names),expected:JSON.stringify(expected)})});
    if(!response.ok)throw new Error(); const result=await response.json();
    if(result.game){const g=leagueData.games.find(x=>x.game_id===form.dataset.game);if(g)Object.assign(g,result.game);}
    if(!result.ok){if(result.game){renderSchedule();const updated=[...document.querySelectorAll('.volunteer-form')].find(f=>f.dataset.game===form.dataset.game);if(updated)updated.querySelector('[role="status"]').textContent=result.error;}else status.textContent=result.error;return;}
    renderSchedule();const updated=[...document.querySelectorAll('.volunteer-form')].find(f=>f.dataset.game===form.dataset.game);if(updated)updated.querySelector('[role="status"]').textContent="Signups saved!";
  }catch(e){status.textContent="Could not confirm saving. Refresh before retrying.";}finally{button.disabled=false;}
}
async function refreshVolunteers(){
  if(!config.signupUrl)return;
  try{const r=await fetch(config.signupUrl,{cache:"no-store"});const data=await r.json();if(!data.ok)throw new Error();leagueData.games.forEach(g=>{if(data.games[g.game_id])Object.assign(g,data.games[g.game_id]);});}catch(e){console.warn("Could not refresh volunteer assignments",e);}
}

function scheduleRecord(name){
  const team=leagueData.teams.find(t=>teamMatches(name,t));
  return team ? ` <span class="schedule-record">(${safe(teamRecord(team).record)})</span>` : "";
}
function renderSchedule(){
  const configuredWeeks = Number(config.seasonWeeks) || 12;
  const weeks=[...new Set([
    ...Array.from({length:configuredWeeks},(_,i)=>String(i+1)),
    ...leagueData.games.map(g=>String(g.week||"1"))
  ])].sort((a,b)=>Number(a)-Number(b));
  const select=$("week-select"), old=select.value;
  select.innerHTML='<option value="all">Full Season</option>'+weeks.map(w=>`<option value="${safe(w)}">Week ${safe(w)}</option>`).join("");
  if(old==="all"||weeks.includes(old))select.value=old;
  const week=select.value||"all";
  const games=leagueData.games.filter(g=>week==="all"||String(g.week||"1")===week).sort((a,b)=>phaseOrder(a,b)||Number(a.week||1)-Number(b.week||1)||String(a.date||"").localeCompare(String(b.date||"")));
  $("schedule-list").innerHTML=games.length?games.map((g,i)=>{
    const newPhase=i===0||gameType(g)!==gameType(games[i-1]);
    const phase=newPhase?`<h2 class="schedule-phase ${gameType(g)}">${phaseLabel(gameType(g))}</h2>`:"";
    const heading=week==="all"&&(newPhase||String(g.week||1)!==String(games[i-1].week||1))?`<div class="week-label">WEEK ${safe(g.week||1)}</div>`:"";
    const final=(g.status||"").toLowerCase()==="final";
    const score=final?`${number(g.home_score)} – ${number(g.away_score)}`:"VS";
    return `${phase}${heading}<section class="game-with-volunteers"><article class="game-card" data-game="${safe(g.game_id)}" tabindex="0" role="button" aria-label="View ${safe(g.home_team)} versus ${safe(g.away_team)} box score">
      <div class="game-date"><strong>${safe(dateLabel(g.date))}</strong>${safe(g.time||"Time TBD")}</div>
      <div class="matchup"><span class="team-name">${teamLabel(g.home_team,"White")}${scheduleRecord(g.home_team)}</span><span class="versus">VS</span><span class="team-name">${teamLabel(g.away_team,"Black")}${scheduleRecord(g.away_team)}</span></div>
      <div class="game-result"><strong>${safe(score)}</strong><span class="status-tag ${final?"":"upcoming"}">${safe(g.status||"Scheduled")}</span></div>
    </article>${volunteerForm(g)}</section>`;
  }).join(""):`<div class="empty-state">No games entered for ${week==="all"?"this season":"this week"} yet.<br>Add games to the <strong>Games</strong> tab in your spreadsheet.</div>`;
  document.querySelectorAll(".volunteer-form").forEach(form=>form.addEventListener("submit",saveVolunteers));
  document.querySelectorAll(".game-card").forEach(card=>{card.addEventListener("click",()=>openGame(card.dataset.game));card.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openGame(card.dataset.game)}})});
}
function renderPlayers(){
  const q=$("player-search").value.toLowerCase(), sort=$("player-sort").value;
  const rows=profilePlayers().filter(p=>(p.player+" "+p.team).toLowerCase().includes(q));
  const key={points:"points",rebounds:"rebounds",ppg:"ppg",rpg:"rpg",name:"player"}[sort]||sort;
  rows.sort((a,b)=>sort==="name"?a.player.localeCompare(b.player):shotSort(b,key)-shotSort(a,key));
  $("players-body").innerHTML=rows.length?rows.map(p=>`<tr><td>${playerLink(p.player,p.team,true)}</td><td>${teamLabel(p.team)}</td><td class="num">${p.gp}</td><td class="num">${p.points}</td><td class="num">${p.rebounds}</td><td class="num">${p.ppg.toFixed(1)}</td><td class="num">${p.rpg.toFixed(1)}</td>${shotCells(p)}</tr>`).join(""):`<tr><td colspan="13">No player statistics yet.</td></tr>`;
}
function leaderRows(list,valueKey,suffix){
  return list.slice(0,10).map((p,i)=>`<div class="leader-row"><span class="leader-rank">${String(i+1).padStart(2,"0")}</span><div><div class="leader-name">${playerLink(p.player,p.team)}</div><div class="leader-team">${teamLabel(p.team)}</div></div><div class="leader-value">${valueKey==="ppg"||valueKey==="rpg"||valueKey.endsWith("pct")?p[valueKey].toFixed(1):p[valueKey]}<small style="font:600 9px Inter;color:#8391a0"> ${suffix}</small></div></div>`).join("")||`<div class="empty-state">Leaders will appear after stats are entered.</div>`;
}
function renderLeaders(){
  const p=totals();
  $("points-leaders").innerHTML=leaderRows([...p].sort((a,b)=>b.points-a.points),"points","PTS");
  $("rebound-leaders").innerHTML=leaderRows([...p].sort((a,b)=>b.rebounds-a.rebounds),"rebounds","REB");
  $("ppg-leaders").innerHTML=leaderRows([...p].filter(x=>x.gp>0).sort((a,b)=>b.ppg-a.ppg),"ppg","PPG");
  for(const [id,k,attempt,made] of [['three-made','3pm','3pa','3pm'],['free-made','ftm','fta','ftm'],['three-pct','3pct','3pa','3pm'],['free-pct','ftpct','fta','ftm']]){const pct=k.endsWith('pct');const list=p.filter(x=>pct?x[attempt]>=shotMin():x[made]!=null).map(x=>({...x,[k]:pct?shotPct(x,attempt,made):x[made]})).sort((a,b)=>b[k]-a[k]);$(id+'-leaders').innerHTML=leaderRows(list,k,pct?'%':k.toUpperCase());if(pct)$(id+'-minimum').textContent='Minimum '+shotMin()+' attempts';}
  $("rpg-leaders").innerHTML=leaderRows([...p].filter(x=>x.gp>0).sort((a,b)=>b.rpg-a.rpg),"rpg","RPG");
}
let selectedTeam = null;
let rosterError = "";
const normalized = v => String(v ?? "").trim().toLowerCase();
function teamMatches(value,t){return !!normalized(value) && [t.team_id,t.team_name].some(v=>normalized(v)===normalized(value));}
function teamRoster(t,period=statsPeriod){
  const map=new Map();
  (leagueData.rosters||[]).filter(r=>teamMatches(r.team_id,t)&&r.player_name).forEach(r=>{
    map.set(normalized(r.player_name),{player:r.player_name,captain:["yes","true","1","y"].includes(normalized(r.captain)),games:new Set(),points:0,rebounds:0});
  });
  leagueData.playerStats.filter(s=>teamMatches(s.team_name,t)&&s.player_name).forEach(s=>{const key=normalized(s.player_name);if(!map.has(key))map.set(key,{player:s.player_name,captain:false,games:new Set(),points:0,rebounds:0});});
  periodStats(period).filter(s=>teamMatches(s.team_name,t)&&s.player_name&&s.game_id).forEach(s=>{
    const key=normalized(s.player_name);
    if(!map.has(key))map.set(key,{player:s.player_name,captain:false,games:new Set(),points:0,rebounds:0});
    const p=map.get(key);p.games.add(s.game_id);p.points+=number(s.points);p.rebounds+=number(s.rebounds);addShots(p,s);
  });
  return [...map.values()].map(p=>({...p,gp:p.games.size,ppg:p.games.size?p.points/p.games.size:0,rpg:p.games.size?p.rebounds/p.games.size:0}));
}
function teamRecord(t,period="regular"){
  let wins=0,losses=0,ties=0,points=0,against=0,gp=0;
  periodGames(period).filter(g=>String(g.home_score??"").trim()!==""&&String(g.away_score??"").trim()!=="").forEach(g=>{
    const home=teamMatches(g.home_team,t);if(!home&&!teamMatches(g.away_team,t))return;
    const own=number(home?g.home_score:g.away_score),other=number(home?g.away_score:g.home_score);
    gp++;points+=own;against+=other;if(own>other)wins++;else if(own<other)losses++;else ties++;
  });
  return {wins,losses,ties,gp,points,against,diff:points-against,pct:gp?wins/gp:0,record:`${wins}–${losses}${ties?`–${ties}`:""}`,ppg:gp?points/gp:0};
}
function streakTime(value){
  const m=String(value||'').trim().match(/^(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*(am|pm)?$/i);
  if(!m)return -1;
  let h=Number(m[1]);if(m[3])h=h%12+(m[3].toLowerCase()==='pm'?12:0);
  return h*60+Number(m[2]||0);
}
function teamStreak(t){
  const games=periodGames('regular').filter(g=>[g.home_score,g.away_score].every(v=>String(v??'').trim()!==''&&Number.isFinite(Number(v)))&&(teamMatches(g.home_team,t)||teamMatches(g.away_team,t)));
  games.sort((a,b)=>number(a.week)-number(b.week)||(Date.parse(a.date)-Date.parse(b.date)||0)||streakTime(a.time)-streakTime(b.time)||String(a.game_id).localeCompare(String(b.game_id),undefined,{numeric:true}));
  let kind='',count=0;
  for(const g of games){const home=teamMatches(g.home_team,t),diff=Number(g.home_score)-Number(g.away_score),own=home?diff:-diff;const result=own>0?'W':own<0?'L':'T';count=result===kind?count+1:1;kind=result;}
  return {kind,label:count?kind+count:'—'};
}
function renderStandings(){
  const rows=leagueData.teams.map(t=>({t,...teamRecord(t)})).sort((a,b)=>b.pct-a.pct||b.diff-a.diff||a.t.team_name.localeCompare(b.t.team_name));
  $("standings-body").innerHTML=rows.map((r,i)=>{
    const color=/^#[0-9a-f]{6}$/i.test(r.t.color||"")?r.t.color:"#f28b36";
    const diff=(r.diff>0?"+":"")+r.diff;
    const streak=teamStreak(r.t);
    return `<tr><td>${i+1}</td><td><span class="team-dot" style="background:${color}"></span>${teamLabel(r.t.team_name)}</td><td class="num">${r.gp}</td><td class="num">${r.wins}</td><td class="num">${r.losses}</td><td class="num">${r.gp?(r.pct*100).toFixed(1)+"%":"—"}</td><td class="num streak result-${streak.kind}">${streak.label}</td><td class="num">${r.points}</td><td class="num">${r.against}</td><td class="num">${diff}</td></tr>`;
  }).join("")||'<tr><td colspan="10">No teams entered yet.</td></tr>';
}
function renderTeams(){
  if(!leagueData.teams.some(t=>t.team_id===selectedTeam))selectedTeam=leagueData.teams[0]?.team_id??null;
  $("teams-grid").innerHTML=leagueData.teams.map(t=>{
    const color=/^#[0-9a-f]{6}$/i.test(t.color||"")?t.color:"#f28b36";
    const roster=teamRoster(t),record=teamRecord(t,statsPeriod);
    return `<button type="button" class="team-card roster-card" data-team="${safe(t.team_id)}" aria-haspopup="dialog" aria-controls="team-details">${teamPhoto(t)}<span class="roster-card-title"><span class="team-dot" style="background:${color}"></span>${teamLabel(t.team_name)}</span><span>${roster.length} players · ${record.record} record</span><span class="roster-preview">${roster.map(p=>safe(p.player)+(p.captain?" (C)":"")).join(" · ")||"Roster not entered yet"}</span><span class="roster-link">View season stats →</span></button>`;
  }).join("")||`<div class="empty-state">Add your six teams to the Teams tab.</div>`;
  document.querySelectorAll(".roster-card").forEach(btn=>btn.addEventListener("click",()=>{selectedTeam=btn.dataset.team;renderTeamDetails();const panel=$("team-details");if(!panel.open){panel.showModal();panel.scrollTop=0;}}));
  renderTeamDetails();
}
function renderTeamDetails(){
  const t=leagueData.teams.find(t=>t.team_id===selectedTeam), panel=$("team-details");
  if(!t){if(panel.open)panel.close();return;}
  const record=teamRecord(t,statsPeriod),rows=teamRoster(t),sort=$("roster-sort").value;
  rows.sort((a,b)=>sort==="name"?Number(b.captain)-Number(a.captain)||a.player.localeCompare(b.player):shotSort(b,sort)-shotSort(a,sort)||a.player.localeCompare(b.player));
  $("roster-title").innerHTML=teamLabel(t.team_name);
  $("team-upload-links").innerHTML=photoLink("team",t.team_id,"","Upload / change team photo")+photoLink("logo",t.team_id,"","Upload / change team logo");
  $("roster-record").textContent=record.record;$("roster-count").textContent=rows.length;$("roster-ppg").textContent=record.ppg.toFixed(1);
  $("roster-status").textContent=rosterError;
  $("roster-body").innerHTML=rows.map(p=>`<tr><td>${playerLink(p.player,t.team_name,true)} ${p.captain?'<span class="captain-tag">Captain</span>':""}</td><td class="num">${p.gp}</td><td class="num">${p.points}</td><td class="num">${p.rebounds}</td><td class="num">${p.ppg.toFixed(1)}</td><td class="num">${p.rpg.toFixed(1)}</td>${shotCells(p)}</tr>`).join("")||'<tr><td colspan="12">No roster entries yet.</td></tr>';
  $("team-shooting").textContent="Team shooting: "+shotValues(shotSummary(rows)).map((v,i)=>["3PA","3PM","3P%","FTM","FTA","FT%"][i]+" "+v).join(" · ");
  renderTeamSchedule(t);
}
function renderTeamSchedule(t){
  const games=leagueData.games.filter(g=>teamMatches(g.home_team,t)||teamMatches(g.away_team,t)).sort((a,b)=>number(a.week)-number(b.week)||String(a.date||"").localeCompare(String(b.date||"")));
  const configuredWeeks = Number(config.seasonWeeks) || 12;
  const weeks = [...new Set([...Array.from({length:configuredWeeks},(_,i)=>i+1), ...leagueData.games.map(g=>Number(g.week)).filter(w=>Number.isInteger(w)&&w>0)])].sort((a,b)=>a-b);
  const gameRow = g=>{
    const home=teamMatches(g.home_team,t), own=home?g.home_score:g.away_score, opp=home?g.away_score:g.home_score;
    const final=normalized(g.status)==="final", valid=final&&String(own??"").trim()!==""&&String(opp??"").trim()!=="";
    const result=valid?(number(own)>number(opp)?"W":number(own)<number(opp)?"L":"T"):(g.status||"Scheduled");
    return `<tr><td>${safe(g.week||"—")}</td><td>${safe(dateLabel(g.date))}</td><td>${safe(g.time||"TBD")}</td><td>${teamLabel(home?g.away_team:g.home_team)}</td><td>${home?"White":"Black"}</td><td class="${valid?"result-"+result:""}">${safe(result)}</td><td>${valid?`${number(own)}–${number(opp)}`:"—"}</td></tr>`;
  };
  const section=(type,rows)=>rows.length?`<tr class="team-phase ${type}"><th colspan="7" scope="colgroup">${phaseLabel(type)}</th></tr>${rows.join('')}`:'';
  const regular=weeks.flatMap(w=>{const matches=games.filter(g=>Number(g.week)===w&&gameType(g)==='regular');if(matches.length)return matches.map(gameRow);const weekGames=leagueData.games.filter(g=>Number(g.week)===w);const regularWeek=weekGames.length?weekGames.some(g=>gameType(g)==='regular'):w<=regularWeeks();if(!regularWeek)return [];return [`<tr><td>${w}</td><td>—</td><td>—</td><td><strong>Bye</strong></td><td>—</td><td>—</td><td>—</td></tr>`];});
  regular.push(...games.filter(g=>gameType(g)==='regular'&&!weeks.includes(Number(g.week))).map(gameRow));
  $("team-schedule-body").innerHTML=section('regular',regular)+section('playoffs',games.filter(g=>gameType(g)==='playoffs').map(gameRow));
}
let boxReturn=null;
function boxTeamLink(name,jersey){
  const t=leagueData.teams.find(t=>teamMatches(name,t));
  return t?`<button type="button" class="box-team-link" data-box-team="${safe(t.team_id)}" aria-label="View ${safe(t.team_name)} team profile">${teamLabel(name,jersey)}</button>`:teamLabel(name,jersey);
}
function openTeamFromBox(button){
  const game=$("game-dialog"), panel=$("team-details");
  if(!game.open)return;
  const areas=[game.querySelector(".boxscore-columns"),...game.querySelectorAll(".table-wrap")];
  boxReturn={button,areas:areas.map(el=>({el,top:el.scrollTop,left:el.scrollLeft}))};
  selectedTeam=button.dataset.boxTeam;renderTeamDetails();
  $("back-to-box").hidden=false;game.close();panel.showModal();panel.scrollTop=0;
}
function returnToBox(){
  if(!boxReturn)return;
  const saved=boxReturn;boxReturn=null;$("back-to-box").hidden=true;
  $("team-details").close();$("game-dialog").showModal();
  saved.button.focus({preventScroll:true});
  saved.areas.forEach(({el,top,left})=>{el.scrollTop=top;el.scrollLeft=left;});
}
$("back-to-box").addEventListener("click",returnToBox);
$("game-dialog").addEventListener("click",e=>{const b=e.target.closest(".box-team-link");if(b)openTeamFromBox(b);});
$("team-details").addEventListener("cancel",e=>{if(boxReturn){e.preventDefault();returnToBox();}});
function openGame(id){
  const g=leagueData.games.find(x=>x.game_id===id);if(!g)return;
  const stats=leagueData.playerStats.filter(s=>s.game_id===id);
  $("dialog-week").textContent=`${gameType(g)==="playoffs"?"PLAYOFFS • ":""}WEEK ${g.week||"—"} • ${dateLabel(g.date)}`;
  $("dialog-title").textContent="Game box score";
  $("home-team-heading").innerHTML=boxTeamLink(g.home_team,"White");$("away-team-heading").innerHTML=boxTeamLink(g.away_team,"Black");
  const final=(g.status||"").toLowerCase()==="final";
  $("dialog-score").innerHTML=`<div class="score-side"><span>${boxTeamLink(g.home_team,"White")}</span><strong>${final?number(g.home_score):"—"}</strong></div><div class="score-divider">FINAL SCORE</div><div class="score-side"><span>${boxTeamLink(g.away_team,"Black")}</span><strong>${final?number(g.away_score):"—"}</strong></div>`;
  const side=(team)=>{const t=leagueData.teams.find(t=>teamMatches(team,t));const rows=stats.filter(s=>t?teamMatches(s.team_name,t):normalized(s.team_name)===normalized(team));return rows.length?rows.map(s=>`<tr><td>${playerLink(s.player_name,s.team_name)}</td><td class="num">${number(s.points)}</td><td class="num">${number(s.rebounds)}</td>${shotCells(shotSummary([s]))}</tr>`).join('')+`<tr><td><strong>Team total</strong></td><td>${rows.reduce((a,s)=>a+number(s.points),0)}</td><td>${rows.reduce((a,s)=>a+number(s.rebounds),0)}</td>${shotCells(shotSummary(rows))}</tr>`:`<tr><td colspan="9">No player stats entered</td></tr>`;};
  $("home-stats").innerHTML=side(g.home_team);$("away-stats").innerHTML=side(g.away_team);
  $("game-dialog").showModal();
  $("game-dialog").querySelector(".boxscore-columns").scrollTop=0;
}
async function init(){
  $("league-name").textContent=config.leagueName||"LEAGUE CENTRAL";
  $("season-label").textContent=config.seasonLabel||"SEASON";
  const urls=[config.teamsCsvUrl,config.gamesCsvUrl,config.playerStatsCsvUrl];
  try{
    if(urls.some(Boolean)){
      const [teams,games,playerStats]=await Promise.all([
        getSheet(config.teamsCsvUrl,DEMO.teams),getSheet(config.gamesCsvUrl,DEMO.games),getSheet(config.playerStatsCsvUrl,DEMO.playerStats)
      ]);
      leagueData={teams,games,playerStats};
      $("data-status").textContent="Live spreadsheet data loaded.";
      $("data-status").className="data-status live";
    }else{
      $("data-status").textContent="Preview mode: showing sample data. Connect your Google Sheets tabs in config.js to show your league data.";
    }
  }catch(err){
    $("data-status").textContent="Could not load spreadsheet data. Check that all three tabs are published as CSV and their URLs are correct. Showing sample data instead.";
    $("data-status").className="data-status error";
    leagueData=DEMO;
  }
  if(config.rostersCsvUrl){
    try{leagueData.rosters=await getSheet(config.rostersCsvUrl,[]);}catch(err){rosterError="Could not load Rosters. Showing players from recorded stats only.";}
  }else{rosterError="Rosters CSV not configured. Showing players from recorded stats only.";}
  await refreshVolunteers();
  const players=totals("all");renderSummary(players);renderSchedule();renderPlayers();renderLeaders();renderTeams();renderStandings();
}
document.querySelectorAll(".nav-button").forEach(btn=>btn.addEventListener("click",()=>{
  document.querySelectorAll(".nav-button").forEach(b=>b.classList.toggle("active",b===btn));
  document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active",v.id===`view-${btn.dataset.view}`));
}));
$("week-select").addEventListener("change",renderSchedule);
$("player-search").addEventListener("input",renderPlayers);
$("player-sort").addEventListener("change",renderPlayers);
$("close-dialog").addEventListener("click",()=>$("game-dialog").close());
$("game-dialog").addEventListener("click",e=>{if(e.target===$("game-dialog"))$("game-dialog").close()});
$("close-team").addEventListener("click",() => $("team-details").close());
$("team-details").addEventListener("click",e=>{if(e.target===$("team-details")){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();}});
$("team-details").addEventListener("close",()=>{if(!$("team-details").open){boxReturn=null;$("back-to-box").hidden=true;}if(!$("team-details").open&&!$("game-dialog").open)Array.from(document.querySelectorAll(".roster-card")).find(b=>b.dataset.team===selectedTeam)?.focus({preventScroll:true});});
$("roster-sort").addEventListener("change",renderTeamDetails);
function imageUrl(value){try{const u=new URL(value);return u.protocol==="https:"?u.href:"";}catch{return "";}}
function imageMarkup(url,cls,alt){const src=imageUrl(url);return src?`<img class="${cls}" src="${safe(src)}" alt="${safe(alt)}" loading="lazy" referrerpolicy="no-referrer">`:"";}
function teamLabel(name,jersey=""){const t=leagueData.teams.find(t=>teamMatches(name,t));return `<span class="team-label">${imageMarkup(t?.logo_url,"team-logo","")}${safe(t?.team_name||name)}${jersey?` <svg class="jersey-icon" viewBox="0 0 40 44" width="25" height="28" role="img" aria-label="${jersey} jersey"><title>${jersey} jersey</title><path d="M12 3 L17 5 Q20 14 23 5 L28 3 L30 13 L34 19 L31 22 L31 41 L9 41 L9 22 L6 19 L10 13 Z" fill="${jersey==="White"?"#fff":"#080808"}" stroke="#8b95a5" stroke-width="1.5"/></svg>`:""}</span>`;}
function teamPhoto(t){return imageMarkup(t.team_photo_url,"team-photo",`${t.team_name} team photo`)||'<span class="team-photo-placeholder" aria-hidden="true">🏀</span>';}
function playerLink(name,team,withPhoto=false){
 const t=leagueData.teams.find(t=>teamMatches(team,t));
 const roster=t?(leagueData.rosters||[]).find(r=>teamMatches(r.team_id,t)&&normalized(r.player_name)===normalized(name)):null;
 const avatar=withPhoto?`<span class="list-avatar" aria-hidden="true"><svg viewBox="0 0 48 48" width="48" height="48"><circle cx="24" cy="17" r="8" fill="currentColor"/><path d="M8 44v-4a16 16 0 0 1 32 0v4" fill="currentColor"/></svg>${imageMarkup(roster?.photo_url,"list-avatar-image","")}</span>`:"";
 return `<button type="button" class="player-link${withPhoto?" player-with-photo":""}" data-player="${safe(name)}" data-player-team="${safe(team)}">${avatar}<span>${safe(name)}</span></button>`;
}
function profilePlayers(){const rows=totals();for(const t of leagueData.teams){for(const p of teamRoster(t)){if(!rows.some(r=>normalized(r.player)===normalized(p.player)&&teamMatches(r.team,t)))rows.push({...p,team:t.team_name});}}return rows;}
function openPlayer(name,team){
 const t=leagueData.teams.find(t=>teamMatches(team,t))||{team_name:team};
 const roster=(leagueData.rosters||[]).find(r=>teamMatches(r.team_id,t)&&normalized(r.player_name)===normalized(name));
 const stats=periodStats().filter(s=>teamMatches(s.team_name,t)&&normalized(s.player_name)===normalized(name));
 const games=periodGames().filter(g=>teamMatches(g.home_team,t)||teamMatches(g.away_team,t)).sort((a,b)=>number(a.week)-number(b.week)||String(a.date).localeCompare(String(b.date)));
 const played=new Set(stats.map(s=>s.game_id));const pts=stats.reduce((a,s)=>a+number(s.points),0),reb=stats.reduce((a,s)=>a+number(s.rebounds),0),gp=played.size;
 $("profile-name").textContent=name;$("profile-team").innerHTML=teamLabel(team);$("profile-photo").innerHTML=imageMarkup(roster?.photo_url,"player-photo",`${name} profile photo`)||'<span class="player-photo-placeholder" aria-hidden="true">👤</span>';
 $("player-upload-links").innerHTML=roster?photoLink("player",t.team_id,roster.player_name,"Upload / change picture"):"";
 $("profile-summary").textContent=`${({regular:"Regular season",playoffs:"Playoffs",all:"Combined"})[statsPeriod]} · GP ${gp} · PTS ${pts} · REB ${reb} · PPG ${gp?(pts/gp).toFixed(1):"0.0"} · RPG ${gp?(reb/gp).toFixed(1):"0.0"}`;
 $("profile-summary").textContent+=" · "+shotValues(shotSummary(stats)).map((v,i)=>["3PA","3PM","3P%","FTM","FTA","FT%"][i]+" "+v).join(" · ");
 $("profile-body").innerHTML=games.map(g=>{const home=teamMatches(g.home_team,t),own=home?g.home_score:g.away_score,opp=home?g.away_score:g.home_score,valid=String(own??"").trim()!==""&&String(opp??"").trim()!=="";const result=!valid?"—":number(own)>number(opp)?"W":number(own)<number(opp)?"L":"T";const ss=stats.filter(s=>s.game_id===g.game_id);return `<tr><td>${safe(g.week)}</td><td>${safe(dateLabel(g.date))}</td><td>${teamLabel(home?g.away_team:g.home_team)}</td><td class="result-${result}">${result}</td><td>${valid?`${number(own)}–${number(opp)}`:"—"}</td><td>${ss.length?ss.reduce((a,s)=>a+number(s.points),0):"—"}</td><td>${ss.length?ss.reduce((a,s)=>a+number(s.rebounds),0):"—"}</td>${shotCells(shotSummary(ss))}<td>${ss.length?"Played":"No stats / DNP"}</td></tr>`;}).join("")||'<tr><td colspan="14">No completed team games yet.</td></tr>';
 if($("game-dialog").open)$("game-dialog").close();$("player-dialog").showModal();
}
document.addEventListener("click",e=>{const b=e.target.closest(".player-link");if(b)openPlayer(b.dataset.player,b.dataset.playerTeam);});
$("close-profile").addEventListener("click",()=>$("player-dialog").close());
$("player-dialog").addEventListener("click",e=>{if(e.target===$("player-dialog"))$("player-dialog").close();});
document.addEventListener("error",e=>{if(e.target instanceof HTMLImageElement)e.target.hidden=true;},true);
function photoLink(kind,team,player,label){if(!config.photoManagerUrl)return "";const u=new URL(config.photoManagerUrl);u.search=new URLSearchParams({kind,team,player}).toString();return `<a class="photo-action" href="${safe(u.href)}" target="_blank" rel="noopener noreferrer">${safe(label)}</a>`;}
if(config.photoManagerUrl){const u=new URL(config.photoManagerUrl);u.searchParams.set("mode","admin");$("photo-admin").href=u.href;}else $("photo-admin").hidden=true;
document.querySelectorAll(".stats-period").forEach(el=>el.addEventListener("change",()=>{statsPeriod=el.value;document.querySelectorAll(".stats-period").forEach(x=>x.value=statsPeriod);renderPlayers();renderLeaders();renderTeams();}));
init();