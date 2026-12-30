/* ============================================================
   data.js — Source unique de données + helpers
   Partagé par index.html (planning) et rh.html (pointage RH)
   Modifié via Claude.
   ============================================================ */

// ===== Accès protégé (mot de passe : THEBUREAU) =====
// Pour changer : générer le SHA-256 du nouveau mot de passe et remplacer PWD_HASH.
const PWD_HASH = 'f2fc97cfa4baa8682a96ef023913fb10ab7eb5fd7ee1d5ded2fabfb9c0b849d0';
const PWD_KEY  = 'planning-auth-v1';
async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}
function setupGate() {
  const lock = document.getElementById('lock-screen');
  if (!lock) return;
  if (sessionStorage.getItem(PWD_KEY) === '1') { lock.remove(); return; }
  document.getElementById('lock-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('lock-input');
    const err = document.getElementById('lock-error');
    err.textContent = '';
    const h = await sha256Hex(input.value);
    if (h === PWD_HASH) {
      sessionStorage.setItem(PWD_KEY, '1');
      lock.style.transition = 'opacity .25s ease'; lock.style.opacity = '0';
      setTimeout(() => lock.remove(), 250);
    } else {
      err.textContent = 'Mot de passe incorrect';
      input.value = ''; input.focus();
      lock.querySelector('.lock-card').animate(
        [{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(0)' }],
        { duration: 250 });
    }
  });
}

// ===== Collaborateurs =====
// rtt: true => ce collaborateur peut cumuler des RTT (Charles uniquement)
// end: 'AAAA-MM-JJ' => DERNIER JOUR TRAVAILLÉ (fin de contrat). Ensuite la personne sort du planning
//   (ses shifts passent aux renforts, affichés « poste vacant »), du pointage RH et des alertes, et ses
//   CP cessent de s'acquérir (mois du départ au prorata). Son solde au départ est payé au solde de
//   tout compte. L'historique d'avant reste affiché tel quel.
// Le bâtiment de chaque concierge dépend de la date : voir ORGANISATION ci-dessous.
const COLLABORATORS = {
  Emilie:  { color: 'emilie',  role: 'concierge', shortName: 'Émilie' },
  // Fin de contrat : dernier jour travaillé chez The Bureau le mercredi 16/12/2026 (voir DAY_MESSAGES).
  Flora:   { color: 'flora',   role: 'concierge', shortName: 'Flora', end: '2026-12-16' },
  Cédric:  { color: 'cedric',  role: 'concierge', shortName: 'Cédric' },
  Chiara:  { color: 'chiara',  role: 'concierge', shortName: 'Chiara' },
  Dynah:   { color: 'dynah',   role: 'renfort',   shortName: 'Dynah' },
  Charles: { color: 'charles', role: 'renfort',   shortName: 'Charles', rtt: true },
};
const COLOR_HEX = {
  emilie: '#ec4899', flora: '#a855f7', chiara: '#14b8a6',
  cedric: '#3b82f6', dynah: '#f59e0b', charles: '#10b981', none: '#94a3b8'
};

// ===== Organisation des bâtiments (change dans le temps) =====
// Chaque entrée vaut à partir de `since` jusqu'à l'entrée suivante. Par bâtiment :
//   concierges : rattachés au bâtiment. À deux, ils alternent matin/soir chaque semaine : en semaine de
//                parité 0, concierges[0] fait le matin et concierges[1] le soir ; l'inverse en parité 1.
//                Seul, le concierge fait un créneau unique.
//   shifts     : horaires un jour normal, [matin, soir] à deux, [créneau] seul. Ils fixent aussi
//                l'amplitude d'ouverture contrôlée par le « ! » (début du 1er → fin du dernier).
// swapWeekly (facultatif) : [a, b] → ces deux concierges échangent leurs bâtiments une semaine sur deux.
//   La semaine de `since` garde la répartition écrite, la suivante est inversée, et ainsi de suite.
// rotation (facultatif, par bâtiment) : { anchor } → à partir de la semaine de `anchor`, la personne qui
//   rejoint concierges[0] change de shift à chacun de ses passages dans le bâtiment : 2e shift la 1re fois,
//   matin la suivante, etc. Seules comptent les semaines « normales » (au moins un jour travaillé hors
//   horaires réduits) ; concierges[0] prend l'autre shift. Sur une même semaine, chacun garde son shift.
// En horaires réduits (REDUCED_PERIODS, ponts…), tous les concierges du bâtiment font 9h-17h ensemble.
const ORGANISATION = [
  { since: '2026-06-01',
    TB3: { concierges: ['Flora', 'Emilie'], shifts: ['8h-16h', '11h-19h'] },
    TB4: { concierges: ['Cédric', 'Chiara'], shifts: ['8h-16h', '11h-19h'] } },
  // 21/12/2026 : organisation à 3. Émilie reste toujours à TB3 (25 rue du 4 Septembre). Cédric et Chiara
  // alternent chaque semaine : l'un rejoint Émilie à TB3, l'autre tient TB4 seul. Semaine du 21/12 : Cédric
  // à TB3 et Chiara à TB4 ; semaine du 28/12 : l'inverse ; puis une semaine sur deux (swapWeekly).
  // Les deux semaines de Noël sont en horaires réduits (9h-17h) : les horaires ci-dessous ne jouent qu'à
  // partir du lundi 04/01/2027.
  // 01/01/2027 : TB3 ouvert 8h30-18h (shifts de 8 h calés sur l'ouverture et la fermeture : 8h30-16h30 et
  // 10h-18h), TB4 ouvert 9h-17h. À TB3 (rotation), Cédric et Chiara changent de shift à chacun de leurs
  // passages, hors semaines de vacances en 9h-17h : 04/01 Émilie matin + Cédric 10h-18h, 11/01 Émilie
  // matin + Chiara 10h-18h, 18/01 Cédric matin + Émilie 10h-18h, 25/01 Chiara matin + Émilie 10h-18h…
  // Une semaine donnée, chacun garde le même bâtiment et le même horaire.
  { since: '2026-12-21',
    TB3: { concierges: ['Emilie', 'Cédric'], shifts: ['8h30-16h30', '10h-18h'], rotation: { anchor: '2027-01-04' } },
    TB4: { concierges: ['Chiara'], shifts: ['9h-17h'] },
    swapWeekly: ['Cédric', 'Chiara'] },
];
// Lundi de la semaine d'une date 'AAAA-MM-JJ'
function mondayOf(dateStr) {
  const d = parseD(dateStr);
  d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  return d;
}
// Nombre de semaines entières entre le lundi de la semaine de `fromStr` et `dateStr` (négatif avant)
function weeksSince(fromStr, dateStr) {
  return Math.floor(daysBetween(mondayOf(fromStr), parseD(dateStr)) / 7);
}
// Qui est dans quel bâtiment cette semaine-là (entrée d'ORGANISATION + échange swapWeekly)
function orgAssignment(dateStr) {
  let cur = ORGANISATION[0];
  for (const o of ORGANISATION) if (o.since <= dateStr) cur = o;
  // swapWeekly : les semaines impaires depuis `since`, les deux concierges échangent leurs bâtiments
  if (!cur.swapWeekly || weeksSince(cur.since, dateStr) % 2 === 0) return cur;
  const [a, b] = cur.swapWeekly, swap = p => (p === a ? b : p === b ? a : p);
  return { ...cur,
    TB3: { ...cur.TB3, concierges: cur.TB3.concierges.map(swap) },
    TB4: { ...cur.TB4, concierges: cur.TB4.concierges.map(swap) } };
}
// Semaine « normale » pour un bâtiment : au moins un jour travaillé hors horaires réduits
function isNormalWeek(monday, building) {
  for (let i = 0; i < 5; i++) {
    const d = new Date(monday); d.setDate(d.getDate() + i);
    if (isWorkday(d) && !isReducedFor(d, building)) return true;
  }
  return false;
}
// rotation : nombre de passages précédents (semaines normales depuis `anchor`) de la personne qui rejoint
// concierges[0] cette semaine. Pair → 2e shift (concierges[0] du matin), impair → matin. Mis en cache par
// semaine, car orgFor est appelé pour chaque jour affiché.
const ROTATION_CACHE = {};
function rotationMorningFirst(building, r, dateStr) {
  const monday = mondayOf(dateStr), key = `${building}|${r.anchor}|${fmt(monday)}`;
  if (key in ROTATION_CACHE) return ROTATION_CACHE[key];
  const guest = orgAssignment(fmt(monday))[building].concierges[1];
  let passages = 0;
  for (const m = mondayOf(r.anchor); m < monday; m.setDate(m.getDate() + 7)) {
    if (orgAssignment(fmt(m))[building].concierges[1] === guest && isNormalWeek(m, building)) passages++;
  }
  return (ROTATION_CACHE[key] = passages % 2 === 0);
}
function orgFor(dateStr) {
  let org = orgAssignment(dateStr);
  for (const b of ['TB3', 'TB4']) {
    const r = org[b].rotation;
    if (!r || org[b].concierges.length < 2) continue;
    org = { ...org, [b]: { ...org[b], morningFirst: rotationMorningFirst(b, r, dateStr) } };
  }
  return org;
}
// ===== Pauses déjeuner (organisation à 3, à partir du 21/12/2026) =====
// Pauses décalées d'1 h pour qu'aucun bâtiment ne reste vide. Règle : à TB3, la personne partie en pause LA
// PREMIÈRE relève TB4 pendant la pause de son concierge, puis revient à TB3 vers 14h45. Elle ne quitte TB3
// qu'à 13h30, au retour de pause de sa collègue. Qui part en premier : voir lunchFirst. Affiché jour par
// jour dans l'infobulle « i » du planning, avec les noms du jour (remplaçants compris).
// Blocage (une seule personne à TB3, donc personne pour relever TB4) : comme d'habitude, Dynah prend le
// rôle manquant (remplace à TB3 pendant la pause, puis relève TB4), ou Charles si Dynah n'est pas libre.
const LUNCH = {
  since:    '2026-12-21',
  equity:   '2027-01-04',    // début du partage équitable des relèves (semaines d'avant : shift du matin)
  premier:  '11h30-12h30',   // TB3, 1re pause…
  second:   '12h30-13h30',   // TB3, 2e pause
  releve:   '13h30-14h30',   // …la 1re personne relève TB4 sur ce créneau
  tb4:      '13h30-14h30'    // TB4, pendant la relève
};
// Qui part en pause en premier à TB3 cette semaine-là, et assure donc la relève de TB4 toute la semaine.
// Émilie étant toujours à TB3 (Cédric et Chiara une semaine sur deux), suivre simplement le shift du matin
// lui donnait nettement plus de relèves. Par défaut c'est le matin (la personne arrivée à 10h évite ainsi de
// déjeuner à 11h30), SAUF si cette personne a déjà fait la relève la semaine précédente ou en a fait plus que
// sa collègue depuis `equity`. Résultat 2027 : 18 / 17 / 17 semaines, jamais deux de suite.
// Compté en semaines prévues, sans tenir compte des absences : poser un congé ne change pas la suite du tour.
const LUNCH_FIRST_CACHE = {};
function lunchFirst(dateStr) {
  const key = fmt(mondayOf(dateStr));
  if (key in LUNCH_FIRST_CACHE) return LUNCH_FIRST_CACHE[key];
  const count = {};
  let prev = null, first = null;
  const end = parseD(key), start = mondayOf(LUNCH.equity);
  for (const m = end < start ? new Date(end) : start; m <= end; m.setDate(m.getDate() + 7)) {
    const { concierges: [a, b], morningFirst } = orgFor(fmt(m)).TB3;
    const matin = morningFirst ?? (getWeekParity(m) === 0) ? a : b, autre = matin === a ? b : a;
    first = autre && (matin === prev || (count[matin] || 0) > (count[autre] || 0)) ? autre : matin;
    count[first] = (count[first] || 0) + 1;
    prev = LUNCH_FIRST_CACHE[fmt(m)] = first;
  }
  return first;
}

function conciergesOf(building, dateStr) { return orgFor(dateStr)[building].concierges; }
// Bâtiment d'un concierge à une date (null pour un renfort ou une personne hors organisation)
function buildingOf(person, dateStr) {
  const org = orgFor(dateStr);
  return ['TB3', 'TB4'].find(b => org[b].concierges.includes(person)) || null;
}

// ===== Calendrier =====
// Semaine de référence 08-14/06/2026 = parité 0 (voir ORGANISATION pour qui fait le matin)
const REF_MONDAY    = new Date(2026, 5, 8);
// Périodes en horaires réduits (9h-17h, tous les bâtiments). Les ponts le sont aussi, via isBridgeDay.
// 2027 : vacances scolaires de la zone C (Paris), jours ouvrés seulement. Dates officielles des arrêtés
// du 22/10/2025 (année 2026-2027) et du 21/07/2026 (année 2027-2028), service-public.gouv.fr.
const REDUCED_PERIODS = [
  { start: new Date(2026, 7, 1),  end: new Date(2026, 7, 21) },   // été : 3 premières semaines d'août (01 → 21/08/2026)
  { start: new Date(2026, 11, 21), end: new Date(2027, 0, 1) },   // fêtes : 21/12/2026 → 01/01/2027 (reprise des cours le 04/01)
  { start: new Date(2027, 1, 8),  end: new Date(2027, 1, 19) },   // hiver zone C : 06/02 → reprise le 22/02/2027
  { start: new Date(2027, 3, 5),  end: new Date(2027, 3, 16) },   // printemps zone C : 03/04 → reprise le 19/04/2027
  { start: new Date(2027, 6, 5),  end: new Date(2027, 8, 1) },    // été : 03/07 → rentrée le jeudi 02/09/2027
  { start: new Date(2027, 9, 25), end: new Date(2027, 10, 5) },   // Toussaint : 23/10 → reprise le 08/11/2027
  { start: new Date(2027, 11, 20), end: new Date(2027, 11, 31) }  // Noël : 18/12/2027 → reprise le 03/01/2028
];
const MIN_Y = 2026, MIN_M = 5;                 // juin 2026 = premier mois visible

// ===== Absences (pointage) =====
// Type par jour : 'CP' | 'RTT' | 'AM' (arrêt maladie) | 'ABI' (absence injustifiée) | 'CS' (congé sans solde)
//               | 'PACS' (congé pour événement familial — PACS, non décompté des CP/RTT)
//               | 'CSUP' (congé supplémentaire offert par l'employeur — hors compteurs CP et RTT.
//                 Ne pas confondre avec 'CS', le congé SANS SOLDE.)
//               | 'OFF' (absence dont on ne sait pas encore comment la pointer — hors compteurs CP et RTT.
//                 À requalifier (CP, AM, ABI…) dès que la nature est connue.)
// RTT réservé à Charles. Une absence en chaîne ('CP') = la personne ne travaille pas ce jour.
// DEMI-JOURNÉE : objet { type, half } à la place de la chaîne, ex. { type: 'CP', half: 'aprem' }.
//   half = la moitié POSÉE (non travaillée) : 'matin' ou 'aprem'. Décomptée 0,5 j dans les compteurs.
//   La personne reste au planning et ne fait que l'autre moitié de son shift (8h-16h → 8h-12h ou 12h-16h).
//   Poser la moitié que l'autre concierge du bâtiment couvre déjà (après-midi pour le shift du matin,
//   matin pour celui du soir) : sinon l'amplitude a un trou, signalé par le « ! » du planning.
const ABSENCES = {
  Emilie:  {
    '2026-06-12': 'CP', '2026-07-13': 'CP',
    // CP 17 → 28/08 (jours ouvrés ; week-end 22-23/08 exclu). 27-28/08 : remplacée (voir OVERRIDES).
    '2026-08-17': 'CP', '2026-08-18': 'CP', '2026-08-19': 'CP', '2026-08-20': 'CP', '2026-08-21': 'CP',
    '2026-08-24': 'CP', '2026-08-25': 'CP', '2026-08-26': 'CP', '2026-08-27': 'CP', '2026-08-28': 'CP',
    // Absence du 16/09 : codée en AM, À CONFIRMER (nature de l'arrêt non encore certaine).
    '2026-09-16': 'AM',
    // Arrêt maladie jeudi 15/10 (1 jour). Dynah la remplace sur le soir (remplacement automatique).
    '2026-10-15': 'AM',
    // CP mardi 29 → jeudi 31/12 (3 jours ouvrés, horaires réduits). 29 et 30/12 : Chiara seule à TB3. 31/12 :
    // Chiara est en CP aussi → Dynah tient TB3 (remplacement automatique), Cédric est à TB4.
    '2026-12-29': 'CP', '2026-12-30': 'CP', '2026-12-31': 'CP',
    // CP 18/04 -> 02/05/2027, valide le 01/09/2026 : 15 jours calendaires, 10 ouvres.
    // Week-ends 24-25/04 et 01-02/05 exclus (le 01/05, Fete du Travail, tombe un samedi).
    '2027-04-19': 'CP', '2027-04-20': 'CP', '2027-04-21': 'CP', '2027-04-22': 'CP', '2027-04-23': 'CP',
    '2027-04-26': 'CP', '2027-04-27': 'CP', '2027-04-28': 'CP', '2027-04-29': 'CP', '2027-04-30': 'CP'
  },
  Flora:   {
    '2026-08-10': 'CP', '2026-08-11': 'CP', '2026-08-12': 'CP', '2026-08-13': 'CP', '2026-08-14': 'CP',
    // CP 22 → 23/10 (2 jours ouvrés, jeudi et vendredi). Elle travaille bien les 20 et 21/10.
    // (Ses CP des 28 et 29/12 sont retirés : son contrat s'arrête le 16/12, voir COLLABORATORS.)
    '2026-10-22': 'CP', '2026-10-23': 'CP',
    // Absente vendredi 11/12 et lundi 14 → mercredi 16/12 (son dernier jour) : 4 jours ouvrés, remplacée
    // par les renforts. CP les 11 et 14/12 (déduits de son solde de départ), arrêt maladie les 15 et 16/12.
    '2026-12-11': 'CP', '2026-12-14': 'CP', '2026-12-15': 'AM', '2026-12-16': 'AM'
  },
  Chiara:  {
    '2026-07-24': 'CP', '2026-09-07': 'CP', '2026-09-08': 'CP', '2026-09-09': 'CP', '2026-09-10': 'CP', '2026-09-11': 'CP',
    // Arrêt maladie 14 → 16/09 (non décompté des CP). Remplacée par Dynah : le soir les 14 et 15
    // (remplacement automatique), le matin le 16 par inversion avec Cédric (voir OVERRIDES).
    '2026-09-14': 'AM', '2026-09-15': 'AM', '2026-09-16': 'AM',
    // 17, 18 et 25/11 : 2 jours ouvrés de CP au total (deux demi-journées + une journée entière).
    // 17/11 : Chiara est du matin → elle fait 8h-12h, Cédric (11h-19h) couvre l'après-midi.
    // 18/11 : journée entière, Dynah prend son shift du matin (remplacement automatique).
    // 25/11 : Chiara est du soir → elle fait 15h-19h, Cédric (8h-16h) couvre le matin.
    '2026-11-17': { type: 'CP', half: 'aprem' }, '2026-11-18': 'CP', '2026-11-25': { type: 'CP', half: 'matin' },
    // CP jeudi 31/12 (1 jour ouvré). Cette semaine-là, elle est à TB3 avec Émilie et Cédric tient TB4
    // (alternance, voir ORGANISATION). Émilie étant en CP aussi, Dynah tient TB3 en 9h-17h.
    '2026-12-31': 'CP'
  },
  Cédric:  {
    '2026-06-01': 'PACS', '2026-06-02': 'PACS', '2026-06-03': 'PACS', '2026-06-04': 'PACS',
    // CP 31/07 → 11/08 (jours ouvrés ; week-ends 01-02 et 08-09/08 exclus)
    '2026-07-31': 'CP',
    '2026-08-03': 'CP', '2026-08-04': 'CP', '2026-08-05': 'CP', '2026-08-06': 'CP', '2026-08-07': 'CP',
    '2026-08-10': 'CP', '2026-08-11': 'CP',
    // CP 27-28/08
    '2026-08-27': 'CP', '2026-08-28': 'CP'
  },
  Dynah:   {
    '2026-07-13': 'CP',
    '2026-07-27': 'CP', '2026-07-28': 'CP', '2026-07-29': 'CP', '2026-07-30': 'CP', '2026-07-31': 'CP',
    /* 01-02/08 = samedi/dimanche (off) → non décomptés */
    '2026-08-03': 'CP', '2026-08-04': 'CP', '2026-08-05': 'CP', '2026-08-06': 'CP', '2026-08-07': 'CP',
    '2026-09-09': 'CP', '2026-09-10': 'CP', '2026-09-11': 'CP',
    '2026-09-21': 'CP',
    '2026-10-13': 'CP',
    // CP jeudi 19 et vendredi 20/11 (2 jours ouvrés). Aucun remplacement : les quatre concierges
    // sont présents, Charles reste seul renfort ces deux jours.
    '2026-11-19': 'CP', '2026-11-20': 'CP',
    // CP mardi 22/12 (1 jour ouvré ; d'abord saisi en AM, requalifié le 29/12). Les trois concierges sont
    // présents, aucun remplacement nécessaire : Charles est seul renfort ce jour-là.
    '2026-12-22': 'CP'
  },
  Charles: {
    // H1 : congés payés
    '2026-06-15': 'CP', '2026-06-16': 'CP', '2026-06-17': 'CP', '2026-06-18': 'CP', '2026-06-19': 'CP',
    // H2 : on privilégie les RTT tant qu'ils sont acquis sur le compteur (~1,08/mois), pour ne pas
    // tomber en solde négatif ni en perdre au 31/12.
    '2026-08-24': 'RTT', '2026-08-25': 'RTT', '2026-08-26': 'RTT', '2026-08-27': 'RTT', '2026-08-28': 'RTT',
    // 21 → 25/09 : les 5 jours offerts par la DRH. Codés CSUP, donc hors compteurs CP et RTT :
    // c'est bien un cadeau, il ne consomme aucun droit acquis.
    '2026-09-21': 'CSUP', '2026-09-22': 'CSUP', '2026-09-23': 'CSUP', '2026-09-24': 'CSUP', '2026-09-25': 'CSUP',
    // 28/09 → 02/10 : RTT (10 RTT posés à ce stade, il en restait 3 à placer avant le 31/12).
    '2026-09-28': 'RTT', '2026-09-29': 'RTT', '2026-09-30': 'RTT', '2026-10-01': 'RTT', '2026-10-02': 'RTT',
    // Fêtes : off les 24, 28 et 31/12 (3 jours ouvrés ; il travaille les 22 et 23/12).
    // Les 3 derniers RTT 2026 : 13/13 posés, aucun CP consommé. Les RTT non pris sont perdus au 1er janvier
    // (vérifié sur ses bulletins déc. 2025 → janv. 2026) ; la paie en compte 12,96 au 31/12, d'où ~-0,04.
    '2026-12-24': 'RTT', '2026-12-28': 'RTT', '2026-12-31': 'RTT',
    // Off du lundi 08 au dimanche 21/03/2027 : 10 jours ouvrés (aucun férié). Même règle qu'en 2026 :
    // RTT à hauteur de ce qui est acquis (15 j en 2027, soit 3,75 fin mars) → 3 RTT les 08-10/03,
    // puis 7 CP : le 1er solde sa poche N-1 (1 j, expire au 31/05/2027), les 6 autres sur la poche N.
    '2027-03-08': 'RTT', '2027-03-09': 'RTT', '2027-03-10': 'RTT',
    '2027-03-11': 'CP', '2027-03-12': 'CP',
    '2027-03-15': 'CP', '2027-03-16': 'CP', '2027-03-17': 'CP', '2027-03-18': 'CP', '2027-03-19': 'CP',
    // Off du lundi 07 au dimanche 13/06/2027 : 5 jours ouvrés (aucun férié). Même règle : RTT à hauteur de
    // l'acquis fin juin (7,5 - 3 déjà pris = 4,5) → 4 RTT les 07-10/06, puis 1 CP le 11/06 (poche N-1).
    '2027-06-07': 'RTT', '2027-06-08': 'RTT', '2027-06-09': 'RTT', '2027-06-10': 'RTT',
    '2027-06-11': 'CP'
  }
};

// Libellés des types de pointage
const POINTAGE_LABELS = {
  P:   'Présent',
  CP:  'Congé payé',
  RTT: 'RTT',
  AM:  'Arrêt maladie',
  ABI: 'Absence injustifiée',
  CS:  'Congé sans solde',
  CSUP:'Congé supplémentaire (employeur)',
  PACS:'Congé PACS',
  OFF: 'Absence à préciser'
};

// ===== Cumuls CP / RTT =====
// CONVENTION : tout est compté en JOURS OUVRÉS (lundi-vendredi, fériés exclus). C'est la base
// utilisée par le décompte (countTypeBetween ignore les non-jours-ouvrés), par la modale de demande
// de congé et par CP_LEGAL_DAYS ci-dessous. 25 j ouvrés/an = 5 semaines = l'équivalent des 30 jours
// OUVRABLES du Code du travail (2,5/mois, samedis compris). Ne PAS mélanger les deux bases : acquérir
// 30/an tout en ne décomptant que les jours ouvrés créditait ~5 jours fantômes par personne et par an.
const CP_PER_MONTH  = 25 / 12;             // ≈ 2,083 j ouvrés acquis à la fin de chaque mois (= 25/an)
const ACCRUAL_START = { y: 2026, m: 5 };   // début du suivi des CP : juin 2026 (m: 0=janv)
// RTT : pas de dotation fixe. Charles est cadre au forfait jours → les jours de repos sont
// recalculés chaque année civile par la formule forfait (voir FORFAIT_DAYS + rttAnnualForYear plus bas).
// Report / solde initial DES CP au 31/05/2026 (soldes à fin mai, hors jours posés après cette date).
// ✅ Base VÉRIFIÉE sur les bulletins de paie 2026 de Charles (janvier → août) : l'acquisition y
// progresse de +2,08/mois pour un total de 25,00 sur 12 mois, et sa semaine du 15-19/06/2026 a été
// décomptée 5 jours (et non 6). C'est donc bien une base JOURS OUVRÉS, sans règle du samedi.
// Le report de Charles est confirmé au centime : bulletin de mai 2026 → solde 6,00 = la valeur ci-dessous.
// L'app reproduit exactement les soldes des bulletins : 6,00 (mai) / 3,08 (juin) / 5,17 (juillet) /
// 7,25 (août). Les soldes des cinq autres viennent du même logiciel, donc de la même base.
// Ce report est la poche « CP N-1 » du bulletin : acquise avant le 01/06/2026, consommée en priorité,
// et elle expire le 31/05/2027 (voir cpPots dans rh.html).
// L'acquisition CP (2,5/mois) démarre ensuite en juin via ACCRUAL_START. Les RTT étant recalculés
// chaque année par la formule, il n'y a pas de report manuel à saisir pour eux.
const OPENING_BALANCE = {
  Emilie:  { cp: 20.5 },
  Flora:   { cp: 14 },
  Chiara:  { cp: 5 },
  Cédric:  { cp: 17.5 },
  Dynah:   { cp: 14 },
  Charles: { cp: 6 }
};
// Règles métier : poser des CP/RTT ne réduit PAS l'acquisition. En toute rigueur, le congé sans
// solde (CS) ne génère pas de CP, et l'arrêt maladie non pro génère 2 j/mois (loi 2024) — ces
// réductions ne sont PAS appliquées automatiquement dans les compteurs (à ajuster si besoin).

// Compteur d'heures — { 'AAAA-MM-JJ': [ { person, label, hours } ] }
// hours > 0 : heures supplémentaires faites. hours < 0 : heures DUES, à rattraper plus tard.
// Le total du mois apparaît dans la colonne « H. supp mois » du pointage RH (en rouge si négatif).
const EXTRA_HOURS = {
  '2026-06-24': [ { person: 'Emilie', label: '19h–22h', hours: 3 } ],
  // Cédric finit à 16h au lieu de 19h : 3 h dues, reprises dans « Heures à rattraper » (rh.html). Quand il
  // les aura faites, ajouter le rattrapage dans HOURS_OFF (rh.html), à sa date.
  '2026-09-25': [ { person: 'Cédric', label: 'fin à 16h au lieu de 19h', hours: -3 } ]
};

// Petits messages affichés en haut d'une case du planning : { 'AAAA-MM-JJ': { text, person } }.
// person (facultatif) donne la couleur du message.
const DAY_MESSAGES = {
  '2026-12-16': { text: 'Bonne continuation Flora ! 👋', person: 'Flora' }   // son dernier jour travaillé
};

// Arrangements durables entre binômes, par jour de la semaine — écrasent l'alternance de parité
// (mais restent écrasables par un OVERRIDES ponctuel, appliqué plus tard).
// Format : { TB3|TB4: { since: 'AAAA-MM-JJ', until?: 'AAAA-MM-JJ', days: { <0=dim..6=sam>: { morning, evening } } } }
// `since` évite de réécrire l'historique déjà affiché : avant cette date, l'alternance normale s'applique.
// `until` (inclus) clôt l'arrangement : après, l'alternance normale reprend.
const FIXED_WEEKDAY_SHIFTS = {
  // TB3 — arrangement Flora / Émilie : Flora a besoin de tous ses jeudis soir, elle prend donc tous les
  // jeudis matin (fin à 16h) ; en contrepartie Émilie prend tous les vendredis matin.
  // Neutre sur le cycle de 2 semaines : chacune garde 5 matins et 5 soirs.
  // Ne s'applique PAS en horaires réduits : ces jours-là les deux concierges du bâtiment
  // travaillent ensemble 9h-17h, Flora finit donc à 17h comme tout le monde (arbitré le 01/09/2026).
  // Rien à coder : block() ignore morning/evening en réduit.
  TB3: {
    since: '2026-09-01',   // date de l'accord — l'historique d'avant garde l'alternance normale
    // Fin avec l'arrivée de Cédric à TB3 le 21/12 (Flora part le 16/12 ; les 17 et 18/12, son créneau
    // du jeudi matin / vendredi soir passe au renfort et Émilie garde ses jeudis soir / vendredis matin).
    until: '2026-12-20',
    days: {
      4: { morning: 'Flora',  evening: 'Emilie' },   // jeudi
      5: { morning: 'Emilie', evening: 'Flora'  }    // vendredi
    }
  }
};

// Exceptions manuelles par date — écrasent l'affectation auto du planning (après remplacements)
// Format : { 'AAAA-MM-JJ': { TB3|TB4: { morning|evening: { person, substituteFor } } } }
const OVERRIDES = {
  // 12/06 : exception — Dynah ne peut pas faire le soir. Flora prend le soir (remplace Émilie),
  // et Dynah ouvre le matin (à la place de Flora).
  '2026-06-12': {
    TB3: {
      morning: { person: 'Dynah', substituteFor: 'Flora' },
      evening: { person: 'Flora', substituteFor: 'Emilie' }
    }
  },
  // 01/07 : Flora et Émilie inversent exceptionnellement leurs shifts (par défaut Émilie matin / Flora soir)
  '2026-07-01': {
    TB3: {
      morning: { person: 'Flora' },
      evening: { person: 'Emilie' }
    }
  },
  // 24 → 28/08 : Émilie en CP toute la semaine (parité 1 → Émilie=TB3 matin, Flora=TB3 soir).
  // Inversion Flora / Dynah : Flora ouvre le matin (couvre Émilie) et Dynah prend le soir (shift de Flora),
  // au lieu du remplacement auto qui mettait Dynah le matin. Charles est en RTT → Dynah est le seul renfort.
  '2026-08-24': {
    TB3: {
      morning: { person: 'Flora', substituteFor: 'Emilie' },
      evening: { person: 'Dynah', substituteFor: 'Flora'  }
    }
  },
  '2026-08-25': {
    TB3: {
      morning: { person: 'Flora', substituteFor: 'Emilie' },
      evening: { person: 'Dynah', substituteFor: 'Flora'  }
    }
  },
  '2026-08-26': {
    TB3: {
      morning: { person: 'Flora', substituteFor: 'Emilie' },
      evening: { person: 'Dynah', substituteFor: 'Flora'  }
    }
  },
  // 27-28/08 : idem, mais Cédric est aussi en CP (parité 1 → Cédric=TB4 soir).
  // Naomi (remplaçante externe, absente du pointage RH) prend le shift de Cédric.
  '2026-08-27': {
    TB3: {
      morning: { person: 'Flora', substituteFor: 'Emilie' },
      evening: { person: 'Dynah', substituteFor: 'Flora'  }
    },
    TB4: { evening: { person: 'Naomi', substituteFor: 'Cédric' } }
  },
  '2026-08-28': {
    TB3: {
      morning: { person: 'Flora', substituteFor: 'Emilie' },
      evening: { person: 'Dynah', substituteFor: 'Flora'  }
    },
    TB4: { evening: { person: 'Naomi', substituteFor: 'Cédric' } }
  },
  // 09/09 : Chiara ET Dynah en CP (parité 1 → Chiara=TB4 matin, Cédric=TB4 soir), Charles est donc le
  // seul renfort disponible. Inversion demandée : Charles prend le soir (shift de Cédric) et Cédric
  // bascule sur le matin (il couvre Chiara).
  '2026-09-09': {
    TB4: {
      morning: { person: 'Cédric',  substituteFor: 'Chiara' },
      evening: { person: 'Charles', substituteFor: 'Cédric' }
    }
  },
  // 16/09 : Chiara en arrêt maladie (parité 0 → Cédric=TB4 matin, Chiara=TB4 soir). Dynah la remplace
  // sur toute la période, mais ce jour-là elle inverse et prend le matin ; Cédric bascule sur le soir.
  // Les 14 et 15/09 ne sont volontairement PAS listés : le remplacement auto place déjà Dynah le soir.
  // 25/09 : Cédric ne fait que 11h-16h (3 h dues, voir EXTRA_HOURS) et Dynah assure la fin de
  // service 16h-19h. TB4 passe donc en 3 créneaux : découper un shift entre deux personnes se
  // modélise avec 'slots', chaque créneau portant son propre horaire.
  '2026-09-25': {
    TB4: {
      slots: [
        { person: 'Chiara', time: '8h-16h'  },
        { person: 'Cédric', time: '11h-16h' },
        { person: 'Dynah',  time: '16h-19h', substituteFor: 'Cédric' }
      ]
    }
  },
  '2026-09-16': {
    // Émilie est absente elle aussi ce jour-là. Sans cette ligne TB3, applySubs (qui tourne AVANT
    // applyOverrides) place Dynah sur le soir de TB3, et l'override la reprend pour le matin de TB4 :
    // elle se retrouvait sur deux shifts en même temps. On fixe donc Charles sur le soir de TB3.
    TB3: { evening: { person: 'Charles', substituteFor: 'Emilie' } },
    TB4: {
      morning: { person: 'Dynah',  substituteFor: 'Cédric' },
      evening: { person: 'Cédric', substituteFor: 'Chiara' }
    }
  }
  // (31/12 : plus d'exception. Avec l'alternance Cédric / Chiara, Cédric est à TB4 cette semaine-là ;
  // Chiara et Émilie, toutes deux en CP, auraient dû être à TB3 : Dynah les y remplace.)
};

const MONTHS_FR = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
const DAYS_FR   = ['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'];

// ===== Date du jour =====
const today = new Date(); today.setHours(0, 0, 0, 0);

// ===== Helpers de dates =====
const pad = n => String(n).padStart(2, '0');
const fmt = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m-1, d); };
const fmtFR = s => { const d = parseD(s); return `${pad(d.getDate())}/${pad(d.getMonth()+1)}/${d.getFullYear()}`; };
const todayStr = fmt(today);
function daysBetween(a, b) { return Math.round((b - a) / 86400000); }
function range(startStr, endStr) {
  const a = parseD(startStr), b = parseD(endStr), out = [];
  for (let d = new Date(a); d <= b; d.setDate(d.getDate()+1)) out.push(fmt(d));
  return out;
}
// ===== Jours fériés français — calculés pour toute année (Pâques : Meeus/Jones/Butcher) =====
function easterSunday(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}
const _holidayCache = {};
function frenchHolidays(year) {
  if (_holidayCache[year]) return _holidayCache[year];
  const E = easterSunday(year);
  const plus = n => { const dd = new Date(E); dd.setDate(dd.getDate() + n); return fmt(dd); };
  const h = {
    [`${year}-01-01`]: "Jour de l'An",
    [plus(1)]:  'Lundi de Pâques',
    [`${year}-05-01`]: 'Fête du Travail',
    [`${year}-05-08`]: 'Victoire 1945',
    [plus(39)]: 'Ascension',
    [plus(50)]: 'Lundi de Pentecôte',
    [`${year}-07-14`]: 'Fête nationale',
    [`${year}-08-15`]: 'Assomption',
    [`${year}-11-01`]: 'Toussaint',
    [`${year}-11-11`]: 'Armistice',
    [`${year}-12-25`]: 'Noël',
  };
  _holidayCache[year] = h;
  return h;
}
function isHoliday(d) { return frenchHolidays(d.getFullYear())[fmt(d)]; }
function isWorkday(d) { const w = d.getDay(); return w !== 0 && w !== 6 && !isHoliday(d); }

// ===== RTT — forfait jours (cadres) =====
// Jours de repos d'un cadre au forfait, pour une année civile =
//   jours calendaires − samedis/dimanches − 25 CP légaux − fériés tombant un jour ouvré − forfait annuel.
// Ex. Charles 2026 (forfait 214 j) : 365 − 104 − 25 − 9 − 214 = 13.
// Vérifié sur ses bulletins 2026 : +1,08/mois, forfait 214 confirmé. Le logiciel de paie cumule un
// 1,08 arrondi, donc il affiche 12,96/an là où la formule donne 13 — écart de 0,04 max (0,02-0,03 sur
// un solde mensuel). On garde 13 : c'est le résultat exact de la formule, l'écart est un arrondi
// d'affichage côté paie, pas une différence de droit.
const FORFAIT_DAYS  = { Charles: 214 };
const CP_LEGAL_DAYS = 25;
function daysInYear(year) { return ((year % 4 === 0 && year % 100 !== 0) || year % 400 === 0) ? 366 : 365; }
function weekendDaysInYear(year) {
  let n = 0;
  for (let d = new Date(year, 0, 1); d.getFullYear() === year; d.setDate(d.getDate() + 1)) {
    const w = d.getDay(); if (w === 0 || w === 6) n++;
  }
  return n;
}
function feriesOnWeekdays(year) {
  let n = 0;
  for (const ds in frenchHolidays(year)) { const w = parseD(ds).getDay(); if (w !== 0 && w !== 6) n++; }
  return n;
}
// RTT théoriques de l'année (0 si la personne n'est pas au forfait jours)
function rttAnnualForYear(person, year) {
  const forfait = FORFAIT_DAYS[person];
  if (!forfait) return 0;
  return daysInYear(year) - weekendDaysInYear(year) - CP_LEGAL_DAYS - feriesOnWeekdays(year) - forfait;
}
// Jour de pont : vendredi après un jeudi férié, ou lundi avant un mardi férié
function isBridgeDay(d) {
  if (!isWorkday(d)) return false;
  const dow = d.getDay();
  if (dow === 5) { const p = new Date(d); p.setDate(p.getDate()-1); if (isHoliday(p)) return true; }
  if (dow === 1) { const n = new Date(d); n.setDate(n.getDate()+1); if (isHoliday(n)) return true; }
  return false;
}
// Horaires réduits (les 2 bâtiments) : période globale OU jour de pont
function isReducedDay(d) {
  for (const p of REDUCED_PERIODS) if (d >= p.start && d <= p.end) return true;
  return isBridgeDay(d);
}
// Horaires réduits ponctuels pour UN bâtiment précis (en plus des périodes globales).
// Format : { 'AAAA-MM-JJ': ['TB3'|'TB4', ...] }
const REDUCED_BUILDING_DAYS = {
  '2026-06-26': ['TB4'],   // canicule (40°) et pas de clim à TB4 (TB3 climatisé) → horaires réduits TB4
};
// Le bâtiment donné est-il en horaires réduits ce jour-là ? (période globale OU override bâtiment)
function isReducedFor(d, building) {
  if (isReducedDay(d)) return true;
  const list = REDUCED_BUILDING_DAYS[fmt(d)];
  return !!(list && list.includes(building));
}
function getWeekParity(d) {
  const monday = new Date(d);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const w = Math.floor(daysBetween(REF_MONDAY, monday) / 7);
  return ((w % 2) + 2) % 2;
}
const SN = p => COLLABORATORS[p]?.shortName || p;

// ===== Accès aux absences / heures supp =====
// Entrée normalisée : { type, half } (half = null pour une journée entière), ou null si présent.
function absenceEntry(person, dateStr) {
  const v = ABSENCES[person]?.[dateStr];
  if (!v) return null;
  return typeof v === 'string' ? { type: v, half: null } : { type: v.type, half: v.half || null };
}
function absenceType(person, dateStr) { return absenceEntry(person, dateStr)?.type || null; }
function halfDayOff(person, dateStr) { return absenceEntry(person, dateStr)?.half || null; }
// Sous contrat ce jour-là ? (faux après COLLABORATORS[p].end, le dernier jour travaillé)
function isEmployed(person, dateStr) { const end = COLLABORATORS[person]?.end; return !end || dateStr <= end; }
// Absent TOUTE la journée. Une demi-journée ne retire pas la personne du planning : elle garde
// son shift, réduit de moitié (voir applyHalfDays dans index.html). Après un départ, la personne
// est absente tous les jours : ses shifts passent aux renforts comme pour un congé.
function isAbsent(person, dateStr) {
  if (!isEmployed(person, dateStr)) return true;
  const e = absenceEntry(person, dateStr); return !!e && !e.half;
}
// Horaires « 8h-16h » / « 8h30-16h30 » ⇄ heures décimales [8, 16] / [8.5, 16.5]. null si illisible.
function parseRange(time) {
  const m = /^(\d+)h(\d{2})?-(\d+)h(\d{2})?$/.exec(time || '');
  return m ? [+m[1] + (+m[2] || 0) / 60, +m[3] + (+m[4] || 0) / 60] : null;
}
function fmtH(h) { const hh = Math.floor(h), mm = Math.round((h - hh) * 60); return `${hh}h${mm ? pad(mm) : ''}`; }
// Moitié travaillée d'un shift quand l'autre est posée : 8h-16h → 8h-12h (aprem posée) ou 12h-16h.
function halfShiftTime(time, half) {
  const r = parseRange(time);
  if (!r) return time;
  const [a, b] = r, mid = (a + b) / 2;
  return half === 'matin' ? `${fmtH(mid)}-${fmtH(b)}` : `${fmtH(a)}-${fmtH(mid)}`;
}
// Amplitude d'ouverture d'un bâtiment : 9h-17h en réduit, sinon du début du 1er shift à la fin du dernier.
function openingRange(building, dateStr, reduced) {
  if (reduced) return [9, 17];
  const rs = orgFor(dateStr)[building].shifts.map(parseRange);
  return [Math.min(...rs.map(r => r[0])), Math.max(...rs.map(r => r[1]))];
}
function personExtra(person, dateStr) {
  return (EXTRA_HOURS[dateStr] || []).find(e => e.person === person) || null;
}
