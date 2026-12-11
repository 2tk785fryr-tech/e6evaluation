  /* =====================================================================
     PROMPT ENGINE
     One engine for every worksheet. CFG.kind is 'periodic' or 'transfer';
     paygrade comes from the rate. The prompt is built to get a finished,
     paste-ready draft on the first reply:
       - the Sailor's data sits in one fenced block, so the AI can tell
         facts from instructions
       - length is given as a character budget per element, which models
         follow far better than line counts
       - a fictional example sets the quality bar
       - a silent self-check runs before the AI answers
       - the reply has fixed headings, so the checker below can find the
         write-up inside it
     ===================================================================== */

  var EXAMPLES = {
    E6: [
      'Petty Officer Delgado is the watch section leader this division trusts with its hardest qualification cases, and the instructor who sets its standard.',
      '- Develops Sailors. Built qualification plans for 11 junior Sailors in a section 4 qualifications short; all 4 qualified within 5 months and 3 advanced in rate, leaving the section fully manned for watch.',
      '- Technical Authority. Corrected 21 technical errors across 6 lesson plans before they reached students; averaged 95% on level-of-knowledge examinations, 10 points above the division.',
      '- Pipeline Enabler. Conducted 92 oral checkouts for newly reported students and raised the first-attempt pass rate from 70% to 88%, returning 40 qualified watchstanders to their crews on schedule.',
      'Petty Officer Delgado is a proven leader who excels at every task assigned, highly recommended for Chief Petty Officer.',
      'RSCA:X.XX'
    ],
    E5: [
      'Petty Officer Brennan is the Reactor Operator this division puts on its most demanding training events, and a Second Class already carrying a First Class load.',
      '- Leads the Watch Team. Ran a 5-person watch team through 48 training events with zero procedural compliance discrepancies; qualified 3 junior Sailors on their first watch stations.',
      '- Qualified Early. Qualified Reactor Operator 2 months ahead of the pipeline and averaged 93% on level-of-knowledge examinations, closing a watch gap that had cost the section 6 events.',
      '- Trusted Instructor. Delivered 120 hours of instruction to 160 students with an 89% end-of-event exam average against an 80% standard.',
      'Petty Officer Brennan is a proven leader at every watch station, highly recommended for advancement to First Class Petty Officer.',
      'RSCA:X.XX'
    ],
    TRANSFER: [
      'Petty Officer Ruiz closes a 36-month tour as the instructor who rebuilt this division’s electrical training and the standard other instructors were measured against.',
      '- Develops Sailors. Qualified 26 watchstanders across 4 watch stations during the tour; 9 advanced in rate and 2 were selected Sailor of the Quarter.',
      '- Technical Authority. Rewrote 12 lesson plans and corrected 31 technical errors in the qualification syllabus; student exam averages rose from 82% to 90%.',
      '- Lasting Impact. Trained and fully qualified a relief 3 months before detaching; 7 lesson plans and 5 drill sets written during the tour remain in use site-wide.',
      'Petty Officer Ruiz will be an immediate asset to any engineering department, highly recommended for Chief Petty Officer.',
      'RSCA:X.XX'
    ]
  };

  var FILLER = ['dedicated','hardworking','hard-working','consummate','tireless','tirelessly','outstanding',
                'exceptional','exceptionally','superb','stellar','phenomenal','consistently demonstrates',
                'responsible for','assisted with','assisted in','helped','various','numerous','go-getter',
                'team player','above and beyond','second to none'];

  function nameVal(){ return document.getElementById('f_name').value.trim(); }
  function openerName(){
    var nm = nameVal();
    return 'Petty Officer ' + (nm ? nm : '[Last Name]');
  }

  function budget(){
    var L = parseInt(document.getElementById('f_lines').value, 10) || 16;
    var C = parseInt(document.getElementById('f_chars').value, 10) || 91;
    var bl = Math.max(2, Math.floor((L - 6) / 3));   // lines per bullet; one line is reserved for RSCA
    var per = C - 8;                                    // characters per wrapped line, after word wrap
    return {lines:L, chars:C, bulletLines:bl,
            opening: 2 * per, bullet: bl * per, closing: 2 * per};
  }

  /* fields that are worksheet context for the chain of command, never prompt material */
  var NOT_IN_PROMPT = {f_name:1, f_pfa:1, f_cpo:1, f_industry:1, f_award:1, f_pronoun:1, f_unit:1,
                       f_lasteval:1, f_endeval:1, f_reported:1, f_gained:1, f_moscmd:1, f_mositg:1};

  function memberSheet(){
    var f = fields();
    var sheet = [];
    var currentSection = null;
    for (var i = 0; i < f.length; i++){
      if (NOT_IN_PROMPT[f[i].id]) continue;
      if (!f[i].value) continue;
      var val = f[i].value;
      if (f[i].el.tagName === 'SELECT'){
        val = f[i].el.options[f[i].el.selectedIndex].text;
      }
      if (f[i].section !== currentSection){
        currentSection = f[i].section;
        sheet.push('');
        sheet.push('[' + currentSection.toUpperCase() + ']');
      }
      sheet.push(f[i].label + ': ' + val.replace(/\s*\n\s*/g, ' '));
    }
    var c = collaterals();
    if (c.length){
      sheet.push('');
      sheet.push('[COLLATERAL DUTIES]');
      for (var j = 0; j < c.length; j++) sheet.push((c[j].duty || 'Duty') + ': ' + c[j].detail);
    }
    if (!sheet.length) sheet.push('(nothing entered yet)');
    return sheet.join('\n').replace(/^\n+/, '');
  }

  function periodLine(){
    var a = parseDate(startEl.value), b = parseDate(endEl.value);
    if (!(a && b)) return '';
    var from = new Date(a.getFullYear(), a.getMonth(), a.getDate() + 1);
    return CFG.kind === 'transfer'
      ? 'It covers ' + fmtDate(from) + ' through detachment on ' + fmtDate(b) + '.'
      : 'It covers ' + fmtDate(from) + ' to ' + fmtDate(b) + '.';
  }

  /* Time in the seat only matters to a board when the Sailor arrived during the
     period. Otherwise it is worksheet trivia and stays out of the prompt. */
  function midPeriodArrival(){
    var ps = parseDate(startEl.value), pe = parseDate(endEl.value);
    var g = parseDate(gainEl.value), r = parseDate(repEl.value);
    if (!(ps && pe)) return null;
    var arrival = null, where = '';
    if (g && g > ps){ arrival = g; where = 'was gained to the division'; }
    else if (r && r > ps){ arrival = r; where = 'reported to the command'; }
    if (!arrival) return null;
    var m = monthsBetween(arrival, pe);
    if (m === null || m < 0 || m >= 12) return null;
    return {months: m, where: where, date: fmtDate(arrival)};
  }

  function tourMonths(){
    var pe = parseDate(endEl.value);
    var start = parseDate(repEl.value) || parseDate(gainEl.value);
    if (!(pe && start)) return null;
    var m = monthsBetween(start, pe);
    return (m !== null && m >= 0) ? m : null;
  }

  /* The closing recommendation. Returns the exact phrase the closing must end
     with (or '' when no advancement statement is authorized), and a pattern
     sentence showing a grammatical shape around it. */
  function closingPlan(){
    var qual = ewsSel.value;
    var e5 = paygrade() === 'E5';
    // At E-5 the First Class recommendation is not tied to the watch station;
    // at E-6 the Chief recommendation is gated on EWS.
    var strength = e5 ? (qual ? cpoSel.value : '')
                      : ((qual === 'Yes' || qual === 'In progress') ? cpoSel.value : '');
    var T = targetGrade(), S = qualStation().name, who = openerName();
    var leaving = isLeavingNavy();
    var plan = {phrase:'', pattern:'', rule:'', recommend:false};

    if (strength && (qual === 'Yes' || e5)){
      plan.recommend = true;
      plan.phrase = strength === 'strongest' ? 'highly recommended for ' + T
                  : strength === 'standard'  ? 'has my recommendation for ' + T
                  :                            'recommended for ' + T;
      if (CFG.kind === 'transfer' && leaving){
        plan.rule = 'This Sailor is ' + (departure() === 'retiring' ? 'retiring' : 'separating') +
          ' from the Navy. The advancement recommendation still belongs in the record. Characterize the service completed, then end with the phrase.';
        plan.pattern = who + ' closes a superb tour at this command, ' + plan.phrase + '.';
      } else if (CFG.kind === 'transfer'){
        plan.rule = 'This Sailor is transferring to ' + (departure() === 'fleet' ? 'sea duty' : 'another command') +
          '. Say what the gaining command is getting, then end with the phrase.';
        plan.pattern = who + ' will be an immediate asset to any engineering department, ' + plan.phrase + '.';
      } else {
        plan.rule = e5
          ? 'The write-up closes with a ' + T + ' recommendation. At E-5 this does not depend on watch station qualification. State the leadership quality earning it, then end with the phrase.'
          : 'This Sailor is qualified as ' + S + ', so the write-up closes with a ' + T +
            ' recommendation. State the leadership quality earning it, then end with the phrase.';
        plan.pattern = strength === 'standard'
          ? who + ' is an excellent leader, ' + plan.phrase + '.'
          : who + ' is a proven leader who excels at every task assigned, ' + plan.phrase + '.';
      }
    } else if (qual === 'In progress' && strength){
      plan.recommend = true;
      plan.phrase = (strength === 'strongest' ? 'highly recommended for advancement to '
                   : strength === 'standard'  ? 'has my recommendation for advancement to '
                   :                            'recommended for advancement to ') +
                    T + ' upon qualification as ' + S;
      plan.rule = 'This Sailor is working toward ' + S + ' but is not yet qualified, so the recommendation is conditional on that qualification.';
      plan.pattern = who + ' is an excellent leader, ' + plan.phrase + '.';
    } else {
      var next = document.getElementById('f_next').value.trim();
      if (CFG.kind === 'transfer' && leaving){
        plan.rule = 'This Sailor is ' + (departure() === 'retiring' ? 'retiring' : 'separating') +
          ' and no advancement statement is authorized. Characterize the service completed and the standard the Sailor set. Do not write an advancement recommendation.';
        plan.pattern = who + ' leaves this command better than it was found and set the standard for every instructor who follows.';
      } else if (CFG.kind === 'transfer'){
        plan.rule = 'No advancement statement is authorized. Say what the gaining command is getting. Do not write an advancement recommendation.';
        plan.pattern = who + ' will be an immediate asset to any engineering department.';
      } else {
        plan.rule = (qual === 'No'
          ? (e5 ? 'No ' + T + ' statement is authorized. '
                : 'This Sailor is not qualified as ' + S + ', so do NOT write a ' + T + ' recommendation; a board reads an unearned one as inflation and it damages the record. ')
          : 'No ' + T + ' statement is authorized. ') +
          'Close instead on demonstrated readiness for more responsibility' + (next ? ', naming the next job: ' + next : ', naming the specific next job the Sailor is ready for') + '.';
        plan.pattern = who + ' is performing above paygrade and is ready now for ' + (next ? next.split(/[;,.]/)[0] : 'greater responsibility') + '.';
      }
    }
    return plan;
  }

  function buildPrompt(){
    var B = budget();
    var pg = paygrade();
    var who = openerName();
    var transfer = CFG.kind === 'transfer';
    var plan = closingPlan();
    var arrival = midPeriodArrival();
    var prevWork = (document.getElementById('f_prevwork') || {}).value;
    var hasPrev = !!(prevWork && prevWork.trim()) ||
                  !!((document.getElementById('f_prevdiv') || {}).value || '').trim();
    var legacyIds = ['f_relief','f_legacy','f_remain','f_handover'];
    var hasLegacy = false;
    for (var li = 0; li < legacyIds.length; li++){
      var le = document.getElementById(legacyIds[li]);
      if (le && le.value.trim()) hasLegacy = true;
    }
    var classWord = pg === 'E5' ? 'Second Class' : 'First Class';
    var roleEl = document.getElementById('f_role');
    var role = roleEl ? roleEl.value : '';
    var roleName = role && roleEl.selectedIndex > -1 ? roleEl.options[roleEl.selectedIndex].text : '';
    var divLead = role === 'lpo' || role === 'alpo';
    var ledEl = document.getElementById('f_led');
    var led = ledEl ? ledEl.value.trim() : '';
    var ex = EXAMPLES[transfer ? 'TRANSFER' : (pg === 'E5' ? 'E5' : 'E6')];

    var p = [];
    p.push('ROLE');
    p.push('You are a seasoned U.S. Navy Chief Petty Officer with a nuclear-trained background who has written and screened hundreds of enlisted evaluations. You know NAVPERS 1616/26 and BUPERSINST 1610.10H conventions cold, and you know how selection boards read Block 43: fast, looking for scope, results and leadership, and skipping anything that reads like a job description.');
    p.push('');
    p.push('TASK');
    p.push('Write the Block 43 "Comments on Performance" for the ' + classWord + ' Petty Officer in the data below, on a ' +
           (transfer ? 'Detachment of Individual report. It is the last report this command will write on this Sailor, so it should read as the record of a completed tour, not a snapshot of one year.'
                     : 'periodic report.') + ' ' + periodLine());
    if (transfer && tourMonths() !== null) p.push('The Sailor served ' + tourMonths() + ' months at the command.');
    p.push('Your first reply must be a finished draft the Sailor can paste into the eval and submit with only light edits. Write the draft first; ask your questions after it.');
    p.push('');
    p.push('WHERE THIS SAILOR WORKS');
    p.push('An Interactive Training Group (ITG) at a nuclear power training command. ITG operates and stands watch on land-based propulsion plant trainers, runs most of the site’s training events, and supports the Off Crew Training Group by conducting oral checkouts and boards for newly reported students. Impact here is fleet readiness: watchstanders qualified, students trained and boarded, instruction hours delivered, trainer availability, pass rates, and crews that get their people back qualified and on time. Frame every accomplishment as readiness generated, not tasks completed.');
    p.push('');
    p.push('=== SAILOR DATA (typed by the Sailor) ===');
    p.push('Name to use in the write-up: ' + who);
    p.push(memberSheet());
    p.push('=== END SAILOR DATA ===');
    p.push('');
    p.push('HOW TO USE THE DATA');
    p.push('- The data is your only source of facts. Every number, qualification, award and event in the write-up must come from it.');
    p.push('- Never invent or estimate a number. Simple arithmetic on numbers that are in the data (a sum, a difference, a percentage) is fine.');
    p.push('- Never upgrade the Sailor’s role. "Assisted" does not become "led"; "helped train" does not become "trained".');
    p.push('- You will not have room for everything. Pick the three strongest accomplishments in this order of value: (1) people developed and what happened to them, (2) measurable outcomes such as pass rates, watchstanders qualified or hours saved, (3) scale such as students, events or hours, (4) things only this Sailor did. Activity with no result is the first thing to cut.');
    if (arrival){
      p.push('- This Sailor ' + arrival.where + ' on ' + arrival.date + ', only about ' + arrival.months + ' months before the period ended. If the record is strong, say so once, in the opening or the strongest bullet (for example "in only ' + arrival.months + ' months"). If the record is thin, leave the timeframe out entirely; never use it as an excuse.');
    }
    if (hasPrev){
      p.push('- Part of the period was served in another division (see the data). Work it in where it is strongest and make clear it came earlier in the period. It must not push leadership out of bullet 1.');
    }
    p.push('');
    p.push('WHAT TO WRITE');
    p.push('Six elements, in this order. Each goes on its own line, with no line breaks inside an element.');
    p.push('1. Opening statement: one sentence, two at most, beginning exactly "' + who + ' is". Characterize the Sailor with something specific to this record' + (transfer ? ' and this whole tour' : '') + ', not a generic compliment. No more than ' + B.opening + ' characters.');
    if (divLead){
      p.push('2. Bullet 1, leadership (mandatory first). This Sailor is the division\u2019s ' + roleName +
             (led ? ', leading ' + led : '') + (pg === 'E5' ? ', a billet normally filled by a First Class Petty Officer' : '') +
             '. Lead with that division-level leadership: the people led, what the division accomplished under this Sailor, and what happened to the people developed.' +
             (pg === 'E5' ? ' Make clear, in the opening or this bullet, that a Second Class is filling a First Class billet.' : ''));
      p.push(pg === 'E5'
        ? '3. Bullet 2, technical knowledge and qualification progress.'
        : '3. Bullet 2, technical knowledge and professional expertise.');
    } else if (pg === 'E5'){
      p.push('2. Bullet 1, leadership (mandatory first). At E-5 this is deckplate leadership: running a watch team, training and qualifying junior Sailors, carrying students through events. People led or developed, and what happened to them.');
      p.push('3. Bullet 2, technical knowledge and qualification progress. Boards look hard at how fast and how far an E-5 qualified, and at what the Sailor knows that others come to them for.');
    } else {
      p.push('2. Bullet 1, leadership or mentoring (mandatory first). People led or developed, and what happened to them.');
      p.push('3. Bullet 2, technical knowledge and professional expertise.');
    }
    if (transfer && hasLegacy){
      p.push('4. Bullet 3, what this Sailor leaves behind: the relief trained, watchstanders still qualified, material still in use, programs handed over. A detachment report is where legacy belongs.');
    } else {
      p.push('4. Bullet 3, the strongest remaining accomplishment: watchstanding, training delivery, oral checkouts and boards, a program, or a collateral duty.');
    }
    p.push('5. Closing statement: one sentence, wording rules below. No more than ' + B.closing + ' characters.');
    p.push('6. The last line, by itself, exactly: RSCA:X.XX');
    p.push('   Copy it literally, including the X.XX. The reporting senior fills in the number. It is the only placeholder allowed.');
    p.push('Each bullet is no more than ' + B.bullet + ' characters including its lead-in. The whole write-up, including the RSCA line, must fit Block 43 at ' + B.lines + ' lines of ' + B.chars + ' characters.');
    p.push('');
    p.push('BULLET STYLE');
    p.push('- Format: a hyphen, a space, a Title Case lead-in of one to three words naming the quality, a period, then the evidence. Like this: "- Expert Watchstander. Stood 58 watches as ..."');
    p.push('- Eval voice: start sentences with strong past-tense verbs and drop the subject. No "I", "he", "she", "his" or "her".');
    p.push('- Action, then scope as a number, then the result. End every bullet on its impact: watchstanders qualified, crews ready to get underway, students returned on schedule, hours saved.');
    p.push('- Numerals for every number (9, 88%). A semicolon may join an action to its result.');
    p.push('- Replace command shorthand a board outside this command would not know (ITG, OCTG) with plain words such as "newly reported students". Standard Navy and nuclear terms (EWS, RO, EO, ERS, LPO) are fine.');
    p.push('');
    p.push('NEVER');
    p.push('- Never write in ALL CAPITAL LETTERS. Normal sentence case throughout.');
    p.push('- No filler a board skims past: dedicated, hardworking, consummate professional, tireless, outstanding, exceptional, superb, consistently demonstrates, responsible for, assisted with, helped, various, numerous.');
    p.push('- No ranking statement (#1 of 12, top 5%) and no promotion tier (Early Promote, Must Promote, Promotable). Those belong to the reporting senior.');
    p.push('- No exclamation points, markdown, bold, asterisks or emoji. No placeholders, brackets or blanks to fill in, other than RSCA:X.XX' +
           (nameVal() ? '.' : ' and "[Last Name]", which the Sailor fills in.'));
    p.push('- Nothing classified, NNPI or CUI. Keep technical references generic ("propulsion plant trainer", "casualty control drill set", "watch station qualification"). If anything in the data looks sensitive, leave it out and say so after the draft.');
    p.push('');
    p.push('CLOSING STATEMENT');
    p.push(plan.rule);
    if (plan.phrase){
      p.push('It begins with "' + who + '" and ends with exactly this phrase, word for word: "' + plan.phrase + '".');
    } else {
      p.push('It begins with "' + who + '".');
    }
    p.push('Shape to follow (follow the shape, write your own words): "' + plan.pattern + '"');
    var next = document.getElementById('f_next').value.trim();
    if (next && plan.recommend && !isLeavingNavy()) p.push('If it fits the length, the closing may name the next job the Sailor is ready for (' + next + ') before the recommendation.');
    p.push('');
    p.push('THE STANDARD TO HIT');
    p.push('A fictional Sailor, written to these rules. Match the quality; never reuse its wording, numbers or lead-ins.');
    for (var e = 0; e < ex.length; e++) p.push(ex[e]);
    p.push('');
    p.push('BEFORE YOU ANSWER, CHECK SILENTLY AND FIX ANYTHING THAT FAILS');
    p.push('- It opens with "' + who + ' is".');
    p.push('- Exactly three bullets, and the first is leadership.');
    p.push('- Every number is in the data, or is simple arithmetic on numbers that are.');
    p.push('- No element is over its character limit.');
    p.push('- No capital-letter lines, pronouns, filler words, placeholders or brackets.');
    p.push(plan.phrase ? '- The closing ends with "' + plan.phrase + '."' : '- The closing contains no advancement recommendation.');
    p.push('- The last line is exactly RSCA:X.XX');
    p.push('');
    p.push('REPLY FORMAT. Use these headings, in this order, and nothing before the first one.');
    p.push('READY TO PASTE');
    p.push('(the six elements, each on its own line, ending with RSCA:X.XX, and nothing else)');
    p.push('');
    p.push('ALTERNATE BULLET');
    p.push('(one more bullet, same style and limit, from strong material that did not make the cut, then one line: "Replaces bullet N because ...")');
    p.push('');
    p.push('STRONGER WITH');
    p.push('(up to three specific facts or figures that would most strengthen a bullet, asked as direct questions; then one line naming any of the seven graded traits that this record leaves thin: Professional Knowledge, Quality of Work, Command Climate/Equal Opportunity, Military Bearing/Character, Job Accomplishment/Initiative, Teamwork, Leadership)');
    p.push('');
    p.push('QUESTIONS FOR ME');
    p.push('(up to five questions about this Sailor whose answers would most improve the write-up)');
    p.push('');
    p.push('NEXT PROMPTS');
    p.push('(five short follow-up requests aimed at this draft’s real weaknesses, written so I can paste them straight back to you)');
    return p.join('\n');
  }

  function awardOpening(award){
    if (/Commendation Medal/.test(award)) return 'For meritorious service while serving as';
    if (/Achievement Medal/.test(award)) return 'For professional achievement in the superior performance of [pronoun] duties while serving as';
    return 'For outstanding performance of duty while serving as';
  }

  function monthYear(d){
    var M = ['January','February','March','April','May','June','July','August','September','October','November','December'];
    return d ? M[d.getMonth()] + ' ' + d.getFullYear() : '';
  }

  function buildAwardPrompt(){
    var awardSel = document.getElementById('f_award');
    var award = awardSel && awardSel.value ? awardSel.value : '';
    var pron = (document.getElementById('f_pronoun') || {}).value || '';
    var unit = ((document.getElementById('f_unit') || {}).value || '').trim();
    var who = openerName();
    var start = parseDate(repEl.value) || parseDate(gainEl.value);
    var end = parseDate(endEl.value);
    var opening = awardOpening(award).replace('[pronoun]', pron || '[his/her]');

    var p = [];
    p.push('ROLE');
    p.push('You are a Navy Chief Petty Officer and awards board member who has written and screened hundreds of personal award recommendations. You know an awards board weighs the Summary of Action, and that a citation is formal, tight, and in the Navy’s standard voice.');
    p.push('');
    p.push('TASK');
    p.push('Draft an End of Tour award package ' + (award ? 'for the ' + award : 'and recommend the award level this record supports (Navy and Marine Corps Achievement Medal, Navy and Marine Corps Commendation Medal, or a Letter of Commendation)') +
           ' for the Sailor below, who is detaching from an Interactive Training Group' +
           (start && end ? ' after serving from ' + monthYear(start) + ' to ' + monthYear(end) : '') + '. Write the finished drafts first; ask questions after.');
    p.push('');
    p.push('WHERE THIS SAILOR WORKS');
    p.push('The Interactive Training Group operates and stands watch on land-based propulsion plant trainers, runs most of the site’s training events, and conducts oral checkouts for newly reported students. Its impact is fleet readiness: watchstanders qualified, students trained and boarded, and crews that get their people back qualified and on time.');
    p.push('');
    p.push('=== SAILOR DATA (typed by the Sailor) ===');
    p.push('Name: ' + who + (pron ? '   Pronoun: ' + pron : '') + (unit ? '   Command: ' + unit : ''));
    p.push(memberSheet());
    p.push('=== END SAILOR DATA ===');
    p.push('');
    p.push('WHAT TO PRODUCE');
    p.push('1. SUMMARY OF ACTION. Three to five short paragraphs of prose, no bullets, third person. Paragraph 1: the billet and its scope. Middle paragraphs: the two or three achievements that carry the award, each with its numbers and its result. Last paragraph: the effect on fleet readiness. Lead every paragraph with what was accomplished.');
    p.push('2. PROPOSED CITATION. One paragraph in standard Navy citation form. Spell the rate out in full the first time (MMN2 is Machinist’s Mate Second Class, EMN1 is Electrician’s Mate First Class, ETN1 is Electronics Technician First Class). Begin: "' + opening + ' ' + (unit ? '[billet], ' + unit : '[billet] at [command]') + (start && end ? ', from ' + monthYear(start) + ' to ' + monthYear(end) : '') + '." Then two to four sentences of achievement with numbers. End with the standard closing: "[Rank and last name]’s exceptional professional ability, initiative, and loyal dedication to duty reflected great credit upon ' + (pron === 'her' ? 'herself' : pron === 'his' ? 'himself' : '[himself/herself]') + ' and were in keeping with the highest traditions of the United States Naval Service." Fill every bracket from the data; if something is missing, ask rather than leave a bracket.');
    p.push('3. AWARD LEVEL CHECK. One short paragraph: does this record support ' + (award || 'the level you recommend') + '? If a different level fits better, say so plainly.');
    p.push('');
    p.push('RULES');
    p.push('- The data is the only source of facts. Never invent a number, award, qualification or event; never upgrade the Sailor’s role.');
    p.push('- No filler: dedicated, hardworking, tireless, consummate professional, outstanding, exceptional.');
    p.push('- An award is not an eval. No eval bullets, no advancement recommendation, no ranking.');
    p.push('- Nothing classified, NNPI or CUI. Keep technical references generic.');
    p.push('- Normal sentence case. No markdown, bold or asterisks.');
    p.push('');
    p.push('REPLY FORMAT. Use these headings, in this order.');
    p.push('SUMMARY OF ACTION');
    p.push('PROPOSED CITATION');
    p.push('AWARD LEVEL CHECK');
    p.push('QUESTIONS FOR ME (up to five specific questions that would strengthen the package, including any figure you needed and did not have)');
    return p.join('\n');
  }

  function buildResumePrompt(){
    var industry = ((document.getElementById('f_industry') || {}).value || '').trim();
    var tm = tourMonths();
    var p = [];
    p.push('ROLE');
    p.push('You are a resume writer who specializes in translating military experience for civilian hiring managers and applicant tracking systems, and you have placed many nuclear-trained Navy technicians into industry.');
    p.push('');
    p.push('TASK');
    p.push('Turn the service record below into civilian resume material for a Sailor leaving the Navy, targeting ' + (industry ? industry : 'roles that use their nuclear operations, maintenance and training background') + '. Write the finished material first; ask questions after.');
    p.push('');
    p.push('WHAT THE WORK WAS (in civilian terms)');
    p.push('An instructor and shift operator at a nuclear power training facility: operated and stood watch on full-scale power plant training simulators, delivered technical training, ran qualification checkouts for newly arrived technicians, and kept training on schedule' + (tm !== null ? ' (' + tm + ' months in this role)' : '') + '.');
    p.push('');
    p.push('=== SERVICE RECORD (typed by the Sailor) ===');
    p.push(memberSheet());
    p.push('=== END SERVICE RECORD ===');
    p.push('');
    p.push('WHAT TO PRODUCE');
    p.push('1. PROFESSIONAL SUMMARY: two sentences.');
    p.push('2. EXPERIENCE BULLETS: six to eight bullets, strongest first. Each starts with a strong past-tense verb, states the scope, and ends on a quantified result.');
    p.push('3. SKILLS: one line of transferable, searchable skills an applicant tracking system will look for.');
    p.push('4. TRANSLATION NOTES: every Navy term you converted and what you converted it to, so I can check that nothing was overstated.');
    p.push('');
    p.push('RULES. These matter more than polish.');
    p.push('- No Navy jargon: no rates, watch station names, acronyms, "Sailor", or form numbers. A hiring manager with no military background must understand every line.');
    p.push('- Translate honestly. Engineering Watch Supervisor is a shift supervisor of a power plant control room, not a "manager". Do not inflate scope or invent direct reports.');
    p.push('- Never invent a number. Use only the figures in the record.');
    p.push('- Never claim a degree, license or certification that is not in the record.');
    p.push('- Nothing classified, NNPI or CUI. Describe the work generically (high-hazard industrial operations, control room operations, technical instruction, procedural compliance). Never name plant systems or describe how anything works.');
    p.push('- Plain text, no markdown or bold.');
    p.push('');
    p.push('REPLY FORMAT. Use these headings, in this order: PROFESSIONAL SUMMARY, EXPERIENCE, SKILLS, TRANSLATION NOTES, QUESTIONS FOR ME (up to five, including which bullet would be strongest with one more number).');
    return p.join('\n');
  }

  var outTitle = document.getElementById('out-title');
  function showPrompt(text, title){
    promptText.value = text;
    if (outTitle) outTitle.textContent = title;
    output.className = 'show';
    try {
      if (output.scrollIntoView) output.scrollIntoView({behavior:'smooth', block:'start'});
    } catch(e){ try { output.scrollIntoView(); } catch(e2){} }
  }

  for (var gi = 0; gi < genBtns.length; gi++){
    genBtns[gi].addEventListener('click', function(){
      var kind = this.getAttribute('data-output');
      if (kind === 'award')       showPrompt(buildAwardPrompt(),  'End of Tour award prompt');
      else if (kind === 'resume') showPrompt(buildResumePrompt(), 'Civilian résumé prompt');
      else                        showPrompt(buildPrompt(), CFG.kind === 'transfer' ? 'Detachment eval prompt' : 'Block 43 eval prompt');
    });
  }

  /* =====================================================================
     WRITE-UP CHECKER
     AIs cannot count characters reliably, so the fit is measured here: the
     reply is cleaned, split into its five elements, word-wrapped at the
     Block 43 line width, and checked against the worksheet. The numbers
     check is the hallucination guard: any figure that is not on the
     worksheet gets flagged.
     ===================================================================== */
  var chkIn  = document.getElementById('chk-in');
  var chkOut = document.getElementById('chk-out');
  var chkPrev= document.getElementById('chk-preview');
  var lastClean = '';

  function escHtml(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

  function cleanReply(raw){
    var t = String(raw || '').replace(/\r/g, '');
    var m = /READY TO PASTE[^\n]*\n([\s\S]*?)(?:\n[ \t]*(?:\*\*|#+ *)?(?:ALTERNATE BULLET|STRONGER WITH|QUESTIONS FOR ME|NEXT PROMPTS)\b|$)/i.exec(t);
    if (m) t = m[1];
    t = t.replace(/\*\*|__|`/g, '').replace(/^#+[ \t]*/gm, '').replace(/^>[ \t]?/gm, '');
    var straightened = /[‘’“”–—]/.test(t);
    t = t.replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
         .replace(/\s*—\s*/g, ' - ').replace(/–/g, '-');
    return {text: t, straightened: straightened};
  }

  function splitElements(text){
    var lines = text.split('\n');
    var els = [], seenBullet = false;
    for (var i = 0; i < lines.length; i++){
      var l = lines[i].replace(/^\s+|\s+$/g, '');
      if (!l) continue;
      if (/^(ready to paste)\b/i.test(l)) continue;
      if (/^RSCA\s*:/i.test(l)){
        els.push({type:'rsca', text:l.replace(/^RSCA\s*:\s*/i, 'RSCA:')});
        continue;
      }
      if (/^[-*•]\s+/.test(l)){
        els.push({type:'bullet', text:'- ' + l.replace(/^[-*•]\s+/, '')});
        seenBullet = true;
      } else if (seenBullet && /^Petty Officer\b/i.test(l)){
        els.push({type:'closing', text:l});
      } else if (!els.length){
        els.push({type:'opening', text:l});
      } else {
        els[els.length - 1].text += ' ' + l;
      }
    }
    // a second paragraph before any bullet is part of the opening
    return els;
  }

  function wrap(text, width){
    var words = text.split(/\s+/), out = [], line = '';
    for (var i = 0; i < words.length; i++){
      var w = words[i];
      if (!w) continue;
      if (!line) { line = w; continue; }
      if ((line + ' ' + w).length <= width) line += ' ' + w;
      else { out.push(line); line = w; }
    }
    if (line) out.push(line);
    return out;
  }

  function dataNumbers(){
    var bag = {};
    var f = fields();
    var src = [];
    for (var i = 0; i < f.length; i++) src.push(f[i].value);
    var c = collaterals();
    for (var j = 0; j < c.length; j++) src.push(c[j].duty + ' ' + c[j].detail);
    var tm = tourMonths(); if (tm !== null) src.push(String(tm));
    var arr = midPeriodArrival(); if (arr) src.push(String(arr.months));
    var all = src.join(' ');
    var re = /\d[\d,]*(?:\.\d+)?/g, m;
    while ((m = re.exec(all))) bag[m[0].replace(/,/g, '')] = 1;
    return bag;
  }

  function runCheck(){
    if (!chkIn) return;
    var B = budget();
    var raw = chkIn.value;
    if (!raw.replace(/\s+/g, '')){ chkOut.innerHTML = ''; chkPrev.innerHTML = ''; lastClean = ''; return; }

    var cleaned = cleanReply(raw);
    var els = splitElements(cleaned.text);
    var results = [];
    function add(sev, msg){ results.push({sev:sev, msg:msg}); }

    var bullets = els.filter(function(e){ return e.type === 'bullet'; });
    var opening = els.filter(function(e){ return e.type === 'opening'; })[0];
    var closing = els.filter(function(e){ return e.type === 'closing'; })[0];

    // fit
    var wrapped = [];
    for (var i = 0; i < els.length; i++) wrapped = wrapped.concat(wrap(els[i].text, B.chars));
    var n = wrapped.length;
    if (n > B.lines) add('fail', n + ' lines at ' + B.chars + ' characters — ' + (n - B.lines) + ' over your ' + B.lines + '-line target. Ask the AI to tighten sentences, not drop numbers.');
    else add('pass', n + ' of ' + B.lines + ' lines at ' + B.chars + ' characters' + (B.lines - n ? ' — ' + (B.lines - n) + ' to spare' : ' — exactly full') + '.');

    // structure
    if (!opening) add('fail', 'No opening statement found above the bullets.');
    else {
      var want = openerName() + ' is';
      if (opening.text.toLowerCase().indexOf(want.toLowerCase()) !== 0) add('warn', 'The opening should begin "' + want + '".');
      else add('pass', 'Opening begins "' + want + '".');
    }
    if (bullets.length === 3) add('pass', 'Three bullets.');
    else if (bullets.length > 3) add('warn', bullets.length + ' bullets. Block 43 takes three — did the alternate bullet come along with the paste?');
    else add('warn', bullets.length + ' bullet' + (bullets.length === 1 ? '' : 's') + ' found; the write-up should have three.');
    if (!closing) add('warn', 'No closing statement found. It should start on its own line with "Petty Officer".');
    var rsca = els.filter(function(e){ return e.type === 'rsca'; });
    if (!rsca.length) add('warn', 'Missing the RSCA line. Add "RSCA:X.XX" as the last line.');
    else if (els[els.length - 1].type !== 'rsca') add('warn', 'The RSCA line should be the last line.');
    else add('pass', 'Ends with ' + rsca[0].text + (/X\.XX/i.test(rsca[0].text) ? ' \u2014 your reporting senior fills in the number.' : '.'));

    // lead-ins
    var badLead = [];
    var minor = {a:1, an:1, the:1, of:1, and:1, to:1, for:1, in:1, on:1, from:1, at:1, by:1, with:1};
    for (var b = 0; b < bullets.length; b++){
      var lm = /^- ([^.]{1,40})\.\s+\S/.exec(bullets[b].text);
      var okLead = !!lm;
      if (lm){
        var ws = lm[1].split(/\s+/);
        if (ws.length > 4) okLead = false;
        for (var w = 0; w < ws.length && okLead; w++){
          if (w > 0 && minor[ws[w].toLowerCase()]) continue;
          if (!/^[A-Z0-9]/.test(ws[w])) okLead = false;
        }
      }
      if (!okLead) badLead.push(b + 1);
    }
    if (bullets.length && !badLead.length) add('pass', 'Every bullet opens with a Title Case lead-in and a period.');
    else if (badLead.length) add('warn', 'Bullet ' + badLead.join(' and ') + ' should open with a short Title Case lead-in and a period, like "- Develops Sailors."');

    var body = els.filter(function(e){ return e.type !== 'rsca'; }).map(function(e){ return e.text; }).join('\n');

    // caps
    var capsHit = false;
    for (var k = 0; k < els.length; k++){
      if (els[k].type === 'rsca') continue;
      var letters = els[k].text.replace(/[^A-Za-z]/g, '');
      var ups = els[k].text.replace(/[^A-Z]/g, '');
      if (letters.length > 15 && ups.length / letters.length > 0.6) capsHit = true;
    }
    if (capsHit) add('fail', 'Written in capital letters. Ask the AI to rewrite it in normal sentence case.');

    // placeholders ([Last Name] is the one the Sailor fills in themselves)
    if (/\[Last Name\]/i.test(body)) add('warn', 'Replace [Last Name] with your last name before you paste.');
    if (/\[|\]|\{|\}|\bTBD\b|\bXX+\b|NEED NUMBER|\?\?/i.test(body.replace(/\[Last Name\]/gi, ''))) add('fail', 'Contains a placeholder or bracket. Fill it in or ask the AI to finish that sentence.');

    // ranking / tier
    if (/\b(early promote|must promote|promotable)\b|\bEP\b|\bMP\b|#\s*\d+\s*(of|\/)\s*\d+/i.test(body)) add('fail', 'Contains ranking or promotion-tier language. That belongs to the reporting senior — remove it.');
    else if (/\b(ranked|top \d+%)/i.test(body)) add('warn', 'Reads like a ranking. Make sure it is a fact from your record, not a ranking statement.');

    // closing phrase
    var plan = closingPlan();
    if (closing){
      if (plan.phrase){
        if (closing.text.toLowerCase().indexOf(plan.phrase.toLowerCase()) === -1)
          add('warn', 'The closing should end with "' + plan.phrase + '".');
        else add('pass', 'Closing carries "' + plan.phrase + '".');
      } else if (/recommend/i.test(closing.text) && new RegExp(targetGrade(), 'i').test(closing.text)){
        add('fail', 'The closing recommends ' + targetGrade() + ', but your worksheet does not authorize that statement.');
      }
    }

    // filler
    var low = ' ' + body.toLowerCase().replace(/[^a-z\s-]/g, ' ').replace(/\s+/g, ' ') + ' ';
    var hits = [];
    for (var fi = 0; fi < FILLER.length; fi++){
      if (low.indexOf(' ' + FILLER[fi] + ' ') > -1) hits.push(FILLER[fi]);
    }
    if (hits.length) add('warn', 'Filler a board skims past: ' + hits.join(', ') + '.');

    // pronouns
    var pr = body.match(/\b(he|she|his|her|him|himself|herself)\b/gi);
    if (pr) add('warn', 'Uses a pronoun (' + pr[0] + '). Eval voice drops the subject.');
    if (/!/.test(body)) add('warn', 'Has an exclamation point.');

    // numbers not on the worksheet
    var bag = dataNumbers();
    var found = body.match(/\d[\d,]*(?:\.\d+)?/g) || [];
    var odd = [];
    for (var ni = 0; ni < found.length; ni++){
      var num = found[ni].replace(/,/g, '');
      if (!bag[num] && odd.indexOf(found[ni]) === -1) odd.push(found[ni]);
    }
    if (odd.length) add('warn', 'Check these numbers — they are not on your worksheet: ' + odd.join(', ') + '. The AI may have done arithmetic, or made them up.');
    else if (found.length) add('pass', 'Every number matches your worksheet.');

    if (cleaned.straightened) add('pass', 'Curly quotes and long dashes were straightened so they paste cleanly.');

    // render
    var order = {fail:0, warn:1, pass:2};
    results.sort(function(a, z){ return order[a.sev] - order[z.sev]; });
    var fails = results.filter(function(r){ return r.sev === 'fail'; }).length;
    var warns = results.filter(function(r){ return r.sev === 'warn'; }).length;
    var head = fails ? 'Fix ' + fails + ' item' + (fails > 1 ? 's' : '') + ' before you use this'
             : warns ? 'Close — look at ' + warns + ' item' + (warns > 1 ? 's' : '')
             : 'Ready to paste into Block 43';
    var html = '<div class="chk-head ' + (fails ? 'fail' : warns ? 'warn' : 'pass') + '">' + head + '</div><ul class="chk-list">';
    for (var r = 0; r < results.length; r++){
      html += '<li class="' + results[r].sev + '"><span class="dot"></span>' + escHtml(results[r].msg) + '</li>';
    }
    chkOut.innerHTML = html + '</ul>';

    var pv = '<div class="chk-ruler">How it fits: ' + B.chars + ' characters per line</div><ol class="chk-lines">';
    for (var x = 0; x < wrapped.length; x++){
      pv += '<li' + (x >= B.lines ? ' class="over"' : '') + '>' + escHtml(wrapped[x]) + '</li>';
    }
    chkPrev.innerHTML = pv + '</ol>';

    lastClean = els.map(function(e){ return e.text; }).join('\n');
  }

  if (chkIn){
    var chkTimer = null;
    chkIn.addEventListener('input', function(){
      if (chkTimer) clearTimeout(chkTimer);
      chkTimer = setTimeout(runCheck, 350);
    });
    document.getElementById('chk-run').addEventListener('click', runCheck);
    document.getElementById('f_lines').addEventListener('change', runCheck);
    document.getElementById('f_chars').addEventListener('change', runCheck);
    document.getElementById('chk-copy').addEventListener('click', function(){
      runCheck();
      var flag = document.getElementById('chk-copied');
      if (!lastClean){ flag.textContent = 'Paste a write-up first'; return; }
      function ok(){ flag.textContent = 'Copied'; setTimeout(function(){ flag.textContent = ''; }, 2200); }
      function manual(){ flag.textContent = 'Select the preview and copy by hand'; }
      if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext){
        navigator.clipboard.writeText(lastClean).then(ok, manual);
      } else {
        try {
          var ta = document.createElement('textarea');
          ta.value = lastClean; document.body.appendChild(ta); ta.select();
          if (document.execCommand('copy')) ok(); else manual();
          document.body.removeChild(ta);
        } catch(e){ manual(); }
      }
    });
  }

  /* ---------- demo: fictional sample data, never the Sailor's own draft ---------- */
  if (DEMO){
    var bar = document.getElementById('demobar');
    if (bar) bar.className = 'demobar show';
    var S = CFG.demo.fields || {};
    for (var sid in S){
      var sel = document.getElementById(sid);
      if (sel) sel.value = S[sid];
    }
    collList.innerHTML = '';
    var SC = CFG.demo.collaterals || [];
    if (!SC.length) addCollRow();
    for (var sc = 0; sc < SC.length; sc++) addCollRow(SC[sc].duty, SC[sc].detail);
    ack.checked = true;
    applyDefaultPeriod(false);
    syncCpo();
    updatePeriod();
    refresh();
  }
