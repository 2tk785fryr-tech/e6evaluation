#!/usr/bin/env python3
"""
Builds the ITG eval toolkit site from one template.

  python3 build.py OUT_DIR

Writes: index.html (landing), e6.html, e5.html, transfer.html, demo.html
(a redirect to the E-6 demo), manifest.json, and copies the icons.

Every worksheet shares the same CSS (parts/base.css + parts/extra.css) and the
same engine (parts/engine.js with parts/prompts.js spliced in), so a fix made
once lands on all three pages. Each page is self-contained HTML.
"""
import html, json, os, shutil, sys

HERE = os.path.dirname(os.path.abspath(__file__))
P = lambda *a: os.path.join(HERE, *a)
read = lambda p: open(p, encoding='utf-8').read()
esc = lambda s: html.escape(s, quote=True)

BASE_CSS  = read(P('parts', 'base.css'))
EXTRA_CSS = read(P('parts', 'extra.css'))
ENGINE    = read(P('parts', 'engine.js')).replace('  /*@@PROMPTS@@*/', read(P('parts', 'prompts.js')))

# ------------------------------------------------------------------ form helpers
def field(fid, label, section, kind='text', req=False, num=False, group=None, sub=None,
          placeholder=None, options=None, wrap_id=None, hidden=False, meta=False,
          calc=False, value=None, label_html=None):
    attrs = ['id="%s"' % fid, 'data-field', 'data-section="%s"' % esc(section),
             'data-label="%s"' % esc(label)]
    if req: attrs.append('data-req')
    if num: attrs.append('data-num')
    if group: attrs.append('data-reqgroup="%s"' % group)
    if meta: attrs.append('data-meta')
    if calc: attrs += ['data-calc', 'readonly', 'tabindex="-1"']
    if placeholder: attrs.append('placeholder="%s"' % esc(placeholder))
    if value: attrs.append('value="%s"' % esc(value))
    a = ' '.join(attrs)

    if kind == 'textarea':
        ctrl = '<textarea %s></textarea>' % a
    elif kind == 'select':
        ctrl = '<select %s>%s</select>' % (a, options)
    elif kind == 'date':
        ctrl = '<input type="date" %s>' % a
    else:
        ctrl = '<input type="text" %s autocomplete="off">' % a

    lab = label_html if label_html else esc(label)
    if req: lab += '<span class="req-star">*</span>'
    if num: lab += ' <span class="num-flag">needs a number</span>'
    if calc: lab += ' <span class="calc-flag">calculated</span>'
    if sub: lab += '\n          <span class="sub">%s</span>' % sub
    cls = 'field' + (' hidden' if hidden else '')
    wid = ' id="%s"' % wrap_id if wrap_id else ''
    return ('      <div class="%s"%s>\n        <label for="%s">%s</label>\n        %s\n      </div>'
            % (cls, wid, fid, lab, ctrl))

def grid2(*items):
    return '      <div class="grid2">\n' + '\n'.join(items) + '\n      </div>'

def opts(pairs, placeholder=None):
    out = []
    if placeholder is not None:
        out.append('<option value="">%s</option>' % esc(placeholder))
    for v, t in pairs:
        out.append('<option value="%s">%s</option>' % (esc(v), esc(t)))
    return ''.join(out)

def section(idx, title, hint, body, callout=None):
    c = '      <p class="callout">%s</p>\n' % callout if callout else ''
    return ('  <section class="block">\n    <div class="block-head">\n      <span class="idx">%s</span>\n'
            '      <h3>%s</h3>\n      <span class="hint">%s</span>\n    </div>\n    <div class="block-body">\n'
            '%s%s\n    </div>\n  </section>\n') % (idx, title, hint, c, body)

# ------------------------------------------------------------------ variants
RATES = {
    'E6': [('MMN1', "MMN1 — Machinist's Mate (Nuclear)"),
           ('EMN1', "EMN1 — Electrician's Mate (Nuclear)"),
           ('ETN1', 'ETN1 — Electronics Technician (Nuclear)')],
    'E5': [('MMN2', "MMN2 — Machinist's Mate (Nuclear)"),
           ('EMN2', "EMN2 — Electrician's Mate (Nuclear)"),
           ('ETN2', 'ETN2 — Electronics Technician (Nuclear)')],
}

def rate_select(v):
    if v['key'] == 'transfer':
        o = '<option value="">Select your rate</option>'
        for g in ('E5', 'E6'):
            o += '<optgroup label="%s">%s</optgroup>' % ('E-5' if g == 'E5' else 'E-6', opts(RATES[g]))
    else:
        o = opts(RATES[v['paygrade']], 'Select your rate')
    return field('f_rate', 'Rate', 'Identification', 'select', req=True, options=o)

def sec_identification(v):
    t = v['key'] == 'transfer'
    parts = [grid2(rate_select(v),
                   field('f_name', 'Last name', 'Identification', placeholder='e.g., Vasquez',
                         sub='Used to open and close the write-up: "Petty Officer Vasquez is&hellip;"')),
             field('f_billet', 'Primary billet or title', 'Identification', req=True,
                   placeholder='e.g., Staff Instructor / Watch Section Leader'),
             grid2(field('f_role', 'Leadership billet', 'Identification', 'select',
                         sub=('LPOs and assistant LPOs get a leadership bullet built around running the division.'
                              + (' At E-5 that is a First Class billet, and the write-up says so.' if v['paygrade'] != 'E6' else '')),
                         options=opts([('lpo', 'Leading Petty Officer (LPO)'),
                                       ('alpo', 'Assistant LPO'),
                                       ('wsl', 'Watch section leader'),
                                       ('wcs', 'Work center supervisor')], 'None of these')),
                   field('f_led', 'People you lead', 'Identification', num=True,
                         placeholder='e.g., 14 Sailors in the division'))]
    if t:
        parts.append(field('f_departure', 'Where you are going', 'Identification', 'select', req=True,
                           sub='Changes the closing statement and which outputs you get.',
                           options=opts([('fleet', 'Back to the fleet — sea duty'),
                                         ('shore', 'Another shore command or set of orders'),
                                         ('separating', 'Separating from the Navy'),
                                         ('retiring', 'Retiring')], 'Select one')))
        parts.append(field('f_next', 'Next command, or what is next if separating', 'Identification',
                           sub='A hull, a command, a school, a career field.'))
        parts.append(grid2(
            field('f_lasteval', 'Date of last evaluation', 'Identification', 'date', req=True, meta=True,
                  sub='The ending date of your most recent eval. A detachment report picks up the day after it.'),
            field('f_endeval', 'Detachment date', 'Identification', 'date', req=True, meta=True,
                  sub='The day you detach. A detachment report runs to this date, not to a calendar date.')))
    else:
        parts.append(field('f_next', 'What you are ready for next', 'Identification',
                           sub=v['next_sub']))
        parts.append(grid2(
            field('f_lasteval', 'Date of last evaluation', 'Identification', 'date', meta=True,
                  sub=('Defaulted to the standard %s cycle, which ends 15 %s. If you had a transfer eval or any other eval '
                       'after that date, change this to the ending date of that evaluation.') % (v['grade_label'], v['cycle_name'])),
            field('f_endeval', 'End of evaluation period', 'Identification', 'date', meta=True,
                  sub='Defaults to the current cycle and rolls forward on its own each year.')))
    parts.append('\n      <p class="period-banner" id="period-banner"></p>\n')
    parts.append(grid2(
        field('f_reported', 'Date reported to command', 'Identification', 'date', meta=True),
        field('f_gained', 'Date gained to ITG', 'Identification', 'date', meta=True,
              sub='Later than the date you reported? The time before it goes in "Earlier in the reporting period".')))
    parts.append(grid2(
        field('f_moscmd', 'Months at command', 'Identification', calc=True, placeholder='Enter the date you reported'),
        field('f_mositg', 'Months at ITG', 'Identification', calc=True, placeholder='Enter the date you were gained')))
    return '\n'.join(parts)

def sec_watch(v):
    pg = v['paygrade']
    if pg == 'E6':
        qlabel, qsub, yes = 'Qualified Engineering Watch Supervisor (EWS)?', 'This decides whether the write-up closes with a Chief Petty Officer recommendation.', 'Yes — EWS qualified'
        tg = 'Chief Petty Officer'
    elif pg == 'E5':
        qlabel, qsub, yes = 'Qualified on your supervisory watch station?', 'RO for ETNs, EO for EMNs, ERS for MMNs. For the record — at E-5 the First Class recommendation does not depend on it.', 'Yes — qualified'
        tg = 'First Class Petty Officer'
    else:
        qlabel, qsub, yes = 'Top watch station qualified?', 'Pick your rate first — this question changes between E-5 and E-6.', 'Yes — qualified'
        tg = 'Chief Petty Officer'
    qual = ('      <div class="field">\n        <label for="f_ews"><span id="qual-label-text">%s</span><span class="req-star">*</span>\n'
            '          <span class="sub" id="qual-sub">%s</span>\n        </label>\n'
            '        <select id="f_ews" data-field data-req data-section="Watchstanding" data-label="Top watch station qualified">'
            '<option value="">Select one</option><option value="Yes">%s</option>'
            '<option value="In progress">In progress / in the pipeline</option><option value="No">No</option></select>\n      </div>'
            % (esc(qlabel), esc(qsub), esc(yes)))
    short = tg.replace(' Petty Officer', '')
    cpo = ('      <div class="field hidden" id="cpo-wrap">\n        <label for="f_cpo">Strength of the closing recommendation\n'
           '          <span class="sub">Boards read these as a ladder. Pick the rung your chain of command actually supports &mdash; '
           'overreaching does more damage than a plain recommendation.</span>\n        </label>\n'
           '        <select id="f_cpo" data-field data-section="Watchstanding" data-label="Closing recommendation strength">'
           '<option value="strongest" id="cpo-opt-1">Strongest &mdash; &quot;highly recommended for %s&quot;</option>'
           '<option value="standard" id="cpo-opt-2">Standard &mdash; &quot;has my recommendation for %s&quot;</option>'
           '<option value="measured" id="cpo-opt-3">Measured &mdash; &quot;recommended for %s&quot;</option>'
           '<option value="" id="cpo-opt-4">No %s statement &mdash; close on readiness instead</option></select>\n      </div>'
           % (tg, tg, tg, short))
    return '\n'.join([
        field('f_quals', 'Watch stations qualified', 'Watchstanding', req=True, placeholder='List them'),
        qual, cpo,
        grid2(field('f_stood', 'Stations stood this period', 'Watchstanding', num=True, placeholder='Station and number of watches'),
              field('f_watchct', 'Total watches stood', 'Watchstanding', num=True, placeholder='e.g., 62')),
        field('f_newqual', 'New qualifications earned this period', 'Watchstanding', 'textarea',
              sub='Note how far ahead of the pipeline, if it applies.')])

def sec_lead(v):
    return '\n'.join([
        field('f_lead', 'Your strongest leadership or mentoring accomplishment', 'Leadership and mentoring', 'textarea', req=True,
              sub='Who did you lead or develop, how many, and what was the outcome?'),
        grid2(field('f_qualified', 'Personnel you qualified or signed off', 'Leadership and mentoring', num=True, placeholder='Count and what'),
              field('f_mentored', 'Personnel mentored', 'Leadership and mentoring', num=True, placeholder='e.g., 6')),
        field('f_results', 'What happened to your people', 'Leadership and mentoring', 'textarea',
              sub='Advancements, qualifications completed, SOQ/SOY, awards.'),
        field('f_climate', 'Climate, EO, or command culture contributions', 'Leadership and mentoring', 'textarea',
              sub="Often the weakest trait on a technical Sailor's eval. Don't skip it.")])

def sec_tech(v):
    return '\n'.join([
        field('f_sme', "Systems or subject areas you're the go-to for", 'Technical knowledge', 'textarea', req=True,
              sub='Keep it generic &mdash; system category, not design detail.'),
        grid2(field('f_lok', 'Level-of-knowledge or exam scores', 'Technical knowledge', num=True, placeholder='Your scores, or the average you beat'),
              field('f_tshoot', 'Troubleshooting or casualty response contributions', 'Technical knowledge', num=True, placeholder='Counts and outcomes only')),
        field('f_procs', 'Procedure, publication, or reference expertise', 'Technical knowledge', 'textarea',
              sub='Procedures you wrote, revised, corrected, or are the recognized authority on.'),
        field('f_teach', 'Technical knowledge you passed on', 'Technical knowledge', 'textarea',
              sub='Knowledge gaps you found and closed for others.')])

def sec_training(v):
    return '\n'.join([
        grid2(field('f_events', 'Events instructed or led', 'Training delivery', num=True, group='throughput', placeholder='Type and count'),
              field('f_students', 'Personnel trained', 'Training delivery', num=True, group='throughput', placeholder='e.g., 148')),
        grid2(field('f_hours', 'Hours of instruction delivered', 'Training delivery', num=True, placeholder='e.g., 210'),
              field('f_lessons', 'Lesson plans written or revised', 'Training delivery', num=True, placeholder='e.g., 9')),
        field('f_scenarios', 'Drill sets or scenarios developed and executed', 'Training delivery', 'textarea', sub='Counts, not content.'),
        field('f_rates', 'Pass rates, exam averages, throughput', 'Training delivery', 'textarea', num=True,
              sub='The most persuasive thing you can put on this sheet.')])

def sec_octg(v):
    return '\n'.join([
        grid2(field('f_orals', 'Oral checkouts conducted', 'OCTG support', num=True, group='throughput', placeholder='e.g., 74'),
              field('f_newstu', 'Newly reported students processed', 'OCTG support', num=True, placeholder='e.g., 31')),
        field('f_boardres', 'Board results worth citing', 'OCTG support', 'textarea',
              sub='First-attempt pass rate, gaps identified, time returned to the crews.')])

def sec_programs(v):
    return '\n'.join([
        field('f_programs', 'Programs you own', 'Programs and process'),
        field('f_audit', 'Inspection or audit results, discrepancies found and corrected', 'Programs and process', 'textarea', num=True),
        field('f_improve', 'Process improvements and what they saved', 'Programs and process', 'textarea', num=True,
              sub='Man-hours, rework, dollars, days off a schedule.')])

def sec_legacy(v):
    return '\n'.join([
        field('f_relief', 'Relief trained and turnover completed', 'What you leave behind', 'textarea', num=True,
              sub='Who you qualified to take your place, and how far along they are.'),
        field('f_legacy', 'Material still in use after you go', 'What you leave behind', 'textarea', num=True,
              sub='Lesson plans, drill sets, question banks, trackers, procedures you wrote that outlast your tour.'),
        field('f_remain', 'Watchstanders you qualified who remain', 'What you leave behind', 'textarea', num=True),
        field('f_handover', 'Programs handed over, and their condition', 'What you leave behind', 'textarea',
              sub='Audit results, backlog cleared, state of the records at turnover.')])

def sec_prev(v):
    return '\n'.join([
        grid2(field('f_prevdiv', 'Previous division or command', 'Earlier in the period'),
              field('f_prevtime', 'How much of the period you were there', 'Earlier in the period', placeholder='e.g., first 5 months')),
        field('f_prevrole', 'Billet or role you held there', 'Earlier in the period'),
        field('f_prevwork', 'What you accomplished there', 'Earlier in the period', 'textarea', num=True,
              sub='Same rules: action, scope, result. Numbers wherever you have them.')])

def sec_coll(v):
    return '      <div id="coll-list"></div>\n      <button type="button" class="btn ghost small" id="add-coll">+ Add a duty</button>'

def sec_edu(v):
    return '\n'.join([
        field('f_edu', 'Courses, credits, certifications, NEC earned', 'Education and involvement', 'textarea'),
        field('f_comm', 'FCPOA, volunteer hours, events coordinated', 'Education and involvement', 'textarea', num=True),
        field('f_pfa', 'Most recent PFA', 'Education and involvement', meta=True,
              sub="Not used in the write-up &mdash; it's here so it's on the sheet when you sit down with your chain.")])

def sec_output(v):
    parts = []
    if v['key'] == 'transfer':
        parts.append(field('f_award', 'End of Tour award being recommended', 'Award and resume', 'select', meta=True,
                           sub='Leave it on "not sure" and the AI will recommend a level from the record.',
                           options=opts([('Navy and Marine Corps Achievement Medal', 'Navy and Marine Corps Achievement Medal (NAM)'),
                                         ('Navy and Marine Corps Commendation Medal', 'Navy and Marine Corps Commendation Medal (NCM)'),
                                         ('Flag Letter of Commendation', 'Flag Letter of Commendation'),
                                         ('Letter of Commendation', 'Letter of Commendation')], 'Not sure / let the AI recommend')))
        parts.append(grid2(
            field('f_unit', 'Command name for the citation', 'Award and resume', meta=True,
                  placeholder='As it appears on your orders'),
            field('f_pronoun', 'Pronoun for the citation', 'Award and resume', 'select', meta=True,
                  options=opts([('his', 'his'), ('her', 'her')], 'Select one'))))
        parts.append(field('f_industry', "Industry or role you're targeting after the Navy", 'Award and resume', meta=True,
                           wrap_id='resume-wrap', hidden=True,
                           sub='Shapes the r&eacute;sum&eacute; output: nuclear power operations, maintenance management, training, anything.'))
    parts.append('''      <div class="grid2">
        <div class="field">
          <label for="f_lines">Length of the write-up
            <span class="sub">Block 43 holds 18 lines. Writing shorter forces every sentence to earn its place &mdash; 16 is the sweet spot.</span>
          </label>
          <select id="f_lines">
            <option value="14">14 lines &mdash; tightest</option>
            <option value="15">15 lines</option>
            <option value="16" selected>16 lines &mdash; recommended</option>
            <option value="18">18 lines &mdash; full block</option>
          </select>
        </div>
        <div class="field">
          <label for="f_chars">Characters per line
            <span class="sub">Leave this at 91 unless your command's NAVFIT template differs.</span>
          </label>
          <select id="f_chars">
            <option value="91" selected>91 characters</option>
            <option value="92">92 characters</option>
            <option value="95">95 characters</option>
          </select>
        </div>
      </div>''')
    return '\n'.join(parts)

def worksheet_sections(v):
    t = v['key'] == 'transfer'
    lead_callout = (v['lead_callout'])
    seq = [
        ('Identification', 'Who you are and the period this covers', sec_identification(v), None),
        ('Watchstanding &amp; qualifications', 'Drives the closing recommendation', sec_watch(v), None),
        ('Leadership &amp; mentoring', 'This becomes your first bullet', sec_lead(v), lead_callout),
        ('Technical knowledge &amp; expertise', v['tech_hint'], sec_tech(v), None),
        ('Training delivery', "The bulk of the site's events", sec_training(v), None),
        ('OCTG support', 'Oral checkouts and boards', sec_octg(v), None),
        ('Programs, inspections, process', 'What you own and what it scored', sec_programs(v), None),
    ]
    if t:
        seq.append(('What you leave behind', 'Only a detachment report asks for this', sec_legacy(v),
                    'A detachment eval is the one place your legacy counts. What still works because you were here, and what did you hand over in better shape than you found it?'))
    seq.append(('Earlier in the reporting period', 'Only if you changed divisions mid-cycle', sec_prev(v),
                "Skip this if you were in this division the whole period. If you came from another division partway through, that work still belongs on this eval &mdash; and it's the part people most often leave off."))
    seq += [
        ('Collateral duties', 'Add a row for each', sec_coll(v), None),
        ('Education &amp; command involvement', 'Supports bearing and initiative', sec_edu(v), None),
        ('Award, r&eacute;sum&eacute; &amp; length' if t else 'Output settings', 'Match your command\'s template', sec_output(v), None),
    ]
    return ''.join(section('%02d' % (i + 1), s[0], s[1], s[2], s[3]) for i, s in enumerate(seq))

def reference(v):
    pg = v['paygrade']
    if v['key'] == 'transfer':
        lead = ['- Develops Sailors. Qualified [N] watchstanders across [N] watch stations during the tour; [N] advanced in rate.',
                '- Led From the Front. Ran a [N]-person watch section through [N] evolutions with zero procedural compliance discrepancies.']
        third = ['- Lasting Impact. Trained and fully qualified a relief [N] months before detaching; [N] lesson plans written during the tour remain in use.',
                 '- Pipeline Enabler. Conducted [N] oral checkouts for newly reported students, returning [N] qualified watchstanders to their crews on schedule.']
        closes = ['Petty Officer [Name] will be an immediate asset to any engineering department, highly recommended for Chief Petty Officer.',
                  'Petty Officer [Name] closes a superb tour at this command, has my recommendation for First Class Petty Officer.',
                  'Petty Officer [Name] leaves this command better than it was found and set the standard for every instructor who follows.']
        opening = 'Petty Officer [Name] closes a [N]-month tour as the instructor who [the one thing this tour will be remembered for].'
    elif pg == 'E5':
        lead = ['- First Class Billet. As Assistant LPO for a [N]-Sailor division, ran the qualification program and qualified [N] watchstanders; [N] advanced in rate.',
                '- Leads the Watch Team. Ran a [N]-person watch team through [N] training events with zero procedural compliance discrepancies.',
                '- Develops Juniors. Qualified [N] junior Sailors on their first watch stations; [N] advanced in rate.']
        third = ['- Trusted Instructor. Delivered [N] hours of instruction to [N] students with an [N]% exam average against an [N]% standard.',
                 '- Pipeline Enabler. Conducted [N] oral checkouts for newly reported students, returning [N] qualified watchstanders to their crews on schedule.']
        closes = ['Petty Officer [Name] is a proven leader at every watch station, highly recommended for advancement to First Class Petty Officer.',
                  'Petty Officer [Name] is an excellent leader, has my recommendation for advancement to First Class Petty Officer.',
                  'Petty Officer [Name] is performing above paygrade and is ready now for watch section leader.']
        opening = 'Petty Officer [Name] is the [watch station] this division puts on its most demanding events, and a Second Class already carrying a First Class load.'
    else:
        lead = ['- Develops Sailors. Mentored [N] junior personnel; [N] advanced in rate, [N] completed watch qualification, and [N] earned [recognition].',
                '- Led From the Front. Supervised a [N]-person watch section through [N] evolutions with zero procedural compliance discrepancies.']
        third = ['- Superior Watchstander. Stood [N] watches as [station] across [N] evolutions, generating [N] hours of trainer availability.',
                 '- Pipeline Enabler. Conducted [N] oral checkouts for newly reported students, returning [N] qualified watchstanders to their crews on schedule.']
        closes = ['Petty Officer [Name] is a proven leader who excels at every task assigned, highly recommended for Chief Petty Officer.',
                  'Petty Officer [Name] is an excellent leader, has my recommendation for advancement to Chief Petty Officer upon qualification as Engineering Watch Supervisor.',
                  'Petty Officer [Name] is performing above paygrade and is ready now for assignment as [billet].']
        opening = 'Petty Officer [Name] is the instructor this division routes its hardest qualification cases to, and the watch section leader who returned [N] students to their crews on schedule.'
    tech = ['- Technical Authority. Corrected [N] technical errors across [N] lesson plans before they reached students.',
            '- Mastered the Material. Scored [N]% on level-of-knowledge examinations, [N] points above the division average.']
    code = lambda xs: ''.join('<code>%s</code>' % esc(x) for x in xs)
    return '''
  <h2 class="sec-title" id="reference">Help &amp; reference</h2>

  <details class="ref">
    <summary>Follow-up prompts for the second pass</summary>
    <div class="ref-body">
      <p>The AI's reply ends with follow-ups tailored to your draft. These are the general-purpose ones.</p>
      <p><strong>Length and fit</strong></p>
      <p class="q">Too long for Block 43. Tighten the sentences to fit; do not drop numbers.</p>
      <p class="q">I have 2 lines of room left. Add the most valuable detail I gave you that did not make the draft.</p>
      <p><strong>Strength and tone</strong></p>
      <p class="q">Strip every adjective that is not carrying evidence, then rewrite with harder verbs.</p>
      <p class="q">This reads like a job description. Rewrite each bullet so it ends on the result, not the task.</p>
      <p class="q">The opening statement is generic. Rewrite it so it could only describe this Sailor.</p>
      <p><strong>Content</strong></p>
      <p class="q">Swap in the alternate bullet and show me the full write-up both ways.</p>
      <p class="q">The leadership bullet shows me doing the work. Rewrite it to show me developing people. More detail: &hellip;</p>
      <p class="q">Here are the answers to your questions: &hellip; Rewrite the write-up with them.</p>
      <p><strong>Pressure-testing</strong></p>
      <p class="q">Read this as a selection board member with 90 seconds. What is the weakest bullet, and what would make you skip this record?</p>
      <p class="q">List every factual claim here. Flag anything you inferred rather than something I told you.</p>
    </div>
  </details>

  <details class="ref">
    <summary>Bullet skeletons</summary>
    <div class="ref-body">
      <p>A short Title Case lead-in, a period, then the evidence. Fill in your own numbers.</p>
      <p><strong>Opening statement</strong></p>
      %s
      <p><strong>Bullet 1 &mdash; leadership (mandatory first)</strong></p>
      %s
      <p><strong>Bullet 2 &mdash; technical knowledge</strong></p>
      %s
      <p><strong>Bullet 3 &mdash; strongest remaining material</strong></p>
      %s
      <p><strong>Closing statements</strong></p>
      %s
      <p><strong>Last line, every eval</strong></p>
      <code>RSCA:X.XX</code>
      <p style="margin-top:14px;color:#7A828A;font-size:13px;">Leave RSCA as X.XX &mdash; your reporting senior fills in the number. Boards read recommendations as a ladder &mdash; "highly recommended" sits above "has my recommendation", which sits above a plain "recommended". Claiming a rung your record does not support does more damage than the honest one.</p>
    </div>
  </details>

  <details class="ref">
    <summary>Verb bank</summary>
    <div class="ref-body">
      <p>Use these instead of "was responsible for" or "assisted with."</p>
      <p class="verbs">ADVANCED &middot; AUTHORED &middot; BOARDED &middot; BUILT &middot; CERTIFIED &middot; CONDUCTED &middot; CORRECTED &middot; DELIVERED &middot; DEVELOPED &middot; DIRECTED &middot; DROVE &middot; ELIMINATED &middot; ENABLED &middot; EXECUTED &middot; IDENTIFIED &middot; IMPLEMENTED &middot; INSTRUCTED &middot; LED &middot; MANAGED &middot; MENTORED &middot; OVERHAULED &middot; QUALIFIED &middot; REDESIGNED &middot; RESOLVED &middot; REVISED &middot; STANDARDIZED &middot; SUPERVISED &middot; TRAINED &middot; VALIDATED</p>
    </div>
  </details>

  <details class="ref">
    <summary>How this goes wrong</summary>
    <div class="ref-body">
      <ul>
        <li><strong>Made-up numbers.</strong> The fastest way to get a record questioned. The checker flags any number that is not on your worksheet &mdash; read those flags.</li>
        <li><strong>Duties instead of results.</strong> "Stood watch as EWS" is a job description. "Stood 47 watches as EWS, enabling 312 hours of trainer availability" is an eval bullet.</li>
        <li><strong>Everyone's eval reading the same.</strong> The difference comes from this worksheet, not the prompt. Thin inputs, generic output.</li>
        <li><strong>Leaving off part of the period.</strong> If you changed divisions mid-cycle, fill in "Earlier in the reporting period".</li>
        <li><strong>Ignoring the soft traits.</strong> An all-technical write-up leaves Climate/EO and Military Bearing unsupported.</li>
        <li><strong>Skipping the proofread.</strong> You sign it. You own it.</li>
      </ul>
    </div>
  </details>

  <details class="ref">
    <summary>Using this on a phone or tablet</summary>
    <div class="ref-body">
      <ul>
        <li><strong>Your work saves automatically</strong> on this device as you type, so you can close the tab and come back. Clearing your browser data wipes it &mdash; use <strong>Save draft</strong> to keep a copy or move it to another device.</li>
        <li><strong>Brag sheet PDF</strong> builds a real PDF on your device that looks the same on every phone. Use it rather than Print.</li>
        <li><strong>Email it</strong> shows the steps and copies the subject first, then opens your share sheet with the PDF attached.</li>
        <li>If <strong>Copy</strong> doesn't work, tap into the prompt box, select all, and copy by hand.</li>
      </ul>
    </div>
  </details>
''' % (code([opening]), code(lead), code(tech), code(third), code(closes))

def worksheet(v):
    cfg = {
        'kind': 'transfer' if v['key'] == 'transfer' else 'periodic',
        'paygrade': v['paygrade'],
        'cycleMonth': v.get('cycle_month'),
        'storageKey': v['storage_key'],
        'sheetTitle': v['sheet_title'],
        'fileLabel': v['file_label'],
        'pdfMeta': v['pdf_meta'],
        'demo': v['demo'],
    }
    t = v['key'] == 'transfer'
    gen = ('<button type="button" class="btn primary genbtn" id="gen" data-output="eval" disabled>%s</button>'
           % ('Eval prompt' if t else 'Generate eval prompt'))
    if t:
        gen += ('\n      <button type="button" class="btn primary genbtn" id="genaward" data-output="award" disabled>Award prompt</button>'
                '\n      <button type="button" class="btn primary genbtn hidden" id="genresume" data-output="resume" disabled>R&eacute;sum&eacute; prompt</button>')
    outputs_hint = ('Three prompts come off this one worksheet: your detachment eval, an End of Tour award package, and &mdash; if you are leaving the Navy &mdash; civilian r&eacute;sum&eacute; bullets.<br><br>'
                    if t else '')
    head = '''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="format-detection" content="telephone=no">
<meta name="color-scheme" content="light">
<link rel="manifest" href="manifest.json">
<meta name="theme-color" content="#242A31">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="ITG Eval">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="icon" type="image/png" sizes="192x192" href="icon-192.png">
<title>%s</title>
<style>
%s
%s
</style>
</head>
<body>
''' % (esc(v['title']), BASE_CSS, EXTRA_CSS)

    body = '''
<div class="demobar" id="demobar"><strong>Demo</strong> &mdash; fictional sample data. Nothing here is saved over your own draft. <a href="%s">Open the real worksheet</a></div>

<header class="masthead">
  <div class="wrap">
    <a class="homelink" href="index.html">&larr; All worksheets</a>
    <p class="eyebrow">Interactive Training Group</p>
    <h1>%s</h1>
    <p class="lede">%s</p>
    <a class="helpjump" href="#reference"><strong>Stuck on wording?</strong> Bullet examples, a verb bank, follow-up prompts, and common mistakes are at the bottom of this page.</a>
    <p class="formref">%s</p>
  </div>
</header>

<div class="wrap">

  <div class="opsec">
    <h2>Before you type anything</h2>
    <ul>
      <li><strong>Nothing classified, NNPI, or CUI.</strong> No plant parameters, no design data, no casualty response procedures, no operational schedules.</li>
      <li><strong>Keep technical detail generic.</strong> "Propulsion plant trainer," "casualty control drill set," "watch station qualification." Don't describe what the drill actually was.</li>
      <li><strong>Counts are fine.</strong> Students trained, boards conducted, quals signed, hours delivered. Plant <em>conditions</em> are not.</li>
      <li><strong>Use your own device.</strong> Then type the finished write-up into NAVFIT98A or eNavFit on the government machine.</li>
      <li>If you can't describe something without crossing a line, write that bullet yourself.</li>
    </ul>
    <label class="ack">
      <input type="checkbox" id="ack">
      <span>I understand what does not go into a commercial AI chat.</span>
    </label>
  </div>

  <div class="flow">
    <div><strong>Fill the brag sheet.</strong> Real numbers. It saves on this device as you go.</div>
    <div><strong>Generate the prompt</strong> and paste it into any AI chat.</div>
    <div><strong>Paste the AI's reply</strong> into the checker at the bottom. It fits it to Block 43 and flags problems.</div>
  </div>

  <div class="gauge">
    <span class="gauge-label">Brag sheet readiness</span>
    <div class="segments" id="segments"></div>
    <span class="gauge-state" id="gauge-state">Empty</span>
    <span class="autosave" id="autosave"></span>
    <p class="gauge-note" id="gauge-note">A thin sheet produces a generic eval. Fields marked <span class="num-flag">needs a number</span> carry the most weight.</p>
  </div>

  <p class="callout">Fields with a red bar and <span class="req-star">*</span> are required to generate the prompt. Everything else is optional &mdash; skip anything that doesn't apply to you.</p>

  <h2 class="sec-title">Worksheet</h2>

%s
  <div class="actions no-print">
    <div class="blockers" id="blockers"></div>
    <div class="row">
      %s
      <button type="button" class="btn ghost" id="pdfbtn">Brag sheet PDF</button>
      <button type="button" class="btn ghost" id="emailbtn">Email it</button>
      <button type="button" class="btn ghost" id="printbtn">Print</button>
      <span class="spacer"></span>
      <button type="button" class="btn ghost" id="save">Save draft</button>
      <button type="button" class="btn ghost" id="loadbtn">Load draft</button>
      <input type="file" id="loadfile" accept=".json,application/json" style="display:none">
      <button type="button" class="btn ghost" id="clear">Clear</button>
    </div>
    <p class="action-hint">%s<strong>Email it</strong> walks you through it in two steps &mdash; it shows the directions and copies the subject first, then opens the share sheet when you tap continue. The address to send to is posted in the Discord group, not on this page.</p>
    <div class="email-steps" id="email-steps"></div>
  </div>

  <div id="output">
    <div class="out-head">
      <strong id="out-title">Your prompt</strong>
      <span class="spacer"></span>
      <span class="copied" id="copied"></span>
      <button type="button" class="btn small" id="copy">Copy</button>
    </div>
    <textarea id="prompt-text" spellcheck="false" autocapitalize="off" autocorrect="off"></textarea>
  </div>

  <section class="checker" id="checker">
    <div class="out-head"><strong>Check the AI's write-up</strong></div>
    <div class="checker-body">
      <p>Paste the AI's reply here &mdash; the whole thing or just the READY TO PASTE part. It's fitted to Block 43 at your line width and checked against your worksheet, including any number that isn't on it.</p>
      <textarea id="chk-in" spellcheck="false" placeholder="Paste the AI's reply here"></textarea>
      <div class="row">
        <button type="button" class="btn primary" id="chk-run">Check it</button>
        <button type="button" class="btn ghost" id="chk-copy">Copy clean version</button>
        <span class="copied" id="chk-copied"></span>
      </div>
      <div id="chk-out"></div>
      <div id="chk-preview"></div>
    </div>
  </section>
%s
  <footer class="note">
    The AI drafts, you verify. Ranking, summary group standing, and the EP/MP/P promotion recommendation are set by your chain of command and are deliberately left off this sheet. Everything on this page runs in your browser; nothing is uploaded.
  </footer>

</div>

<div id="printview"></div>

<script>
window.ITG_CFG = %s;
</script>
<script>
%s
</script>
</body>
</html>
''' % (v['file'], esc(v['h1']), v['lede'], v['formref'], worksheet_sections(v), gen, outputs_hint,
       reference(v), json.dumps(cfg, ensure_ascii=False), ENGINE)
    return head + body

# ------------------------------------------------------------------ demo data
E6_DEMO = {
  'fields': {
    'f_rate': 'EMN1', 'f_name': 'Vasquez',
    'f_billet': 'Staff Instructor and Watch Section Leader, Electrical Division',
    'f_reported': '2024-11-04', 'f_gained': '2025-03-10',
    'f_next': 'Division LPO; ready for a sea-going Engineering Department Leading Petty Officer billet',
    'f_quals': 'Engineering Watch Supervisor, Electrical Operator, Shutdown Roving Watch, Instructor',
    'f_ews': 'Yes', 'f_cpo': 'strongest',
    'f_stood': '58 watches as Engineering Watch Supervisor, 21 as Electrical Operator', 'f_watchct': '79',
    'f_newqual': 'Completed Engineering Watch Supervisor qualification in 11 weeks, roughly 6 weeks ahead of the standard pipeline, filling a gap that had left one watch section short.',
    'f_lead': 'Took over a watch section of 9 personnel that was 3 qualifications short and behind on continuing training. Built individual qualification plans for each member, ran weekly progress checks, and qualified all 3 within 4 months. Section finished the period fully qualified with no missed watch commitments.',
    'f_qualified': '14 personnel signed off across 22 watch station qualification cards', 'f_mentored': '7',
    'f_results': '3 of 7 mentees advanced in rate this cycle; 2 earned Instructor qualification; 1 selected as Division Sailor of the Quarter.',
    'f_climate': 'Served on the command Sailor of the Quarter board twice. Ran 4 division all-hands sessions on career development and advancement planning after the last command climate survey flagged low awareness of advancement resources.',
    'f_sme': 'Electrical distribution and switchgear operations, electrical casualty response fundamentals, and instructor-side troubleshooting methodology. Routinely called by other divisions for electrical-side questions during event planning.',
    'f_lok': 'Averaged 94% on level-of-knowledge examinations, 9 points above the division average of 85%',
    'f_tshoot': 'Diagnosed and resolved 11 trainer fidelity discrepancies that would have taught incorrect indications; recovered 3 training events that would otherwise have been scrubbed',
    'f_procs': 'Rewrote 4 outdated electrical section procedures and corrected 17 technical errors during the annual lesson material review.',
    'f_teach': 'Identified a recurring student knowledge gap in electrical casualty indications and built a 45-minute remediation brief now delivered to every incoming class.',
    'f_events': '63 training events instructed or led', 'f_students': '186', 'f_hours': '247', 'f_lessons': '11',
    'f_scenarios': 'Developed 8 casualty control drill sets and validated 14 existing scenarios for the electrical portion of the qualification syllabus.',
    'f_rates': 'Students in events I led averaged 91% on end-of-event examinations against a site standard of 80%. Zero event cancellations attributable to instructor availability.',
    'f_orals': '88', 'f_newstu': '34',
    'f_boardres': 'First-attempt oral checkout pass rate rose from 71% to 89% after I standardized the question bank and pre-board expectations brief. Returned 34 students to their crews on or ahead of schedule.',
    'f_programs': 'Division Training Petty Officer; Electrical Qualification Program',
    'f_audit': 'Zero discrepancies on the annual training records audit; identified and corrected 23 record deficiencies across the division before the audit window.',
    'f_improve': 'Rebuilt the qualification tracking process from paper routing to a single shared tracker, cutting roughly 6 man-hours per week of administrative effort and eliminating 3 missed sign-off deadlines per month.',
    'f_prevdiv': 'Reactor Controls Division', 'f_prevtime': 'first 4 months of the reporting period',
    'f_prevrole': 'Watch Supervisor and Divisional Training Petty Officer',
    'f_prevwork': 'Supervised a 6-person watch team through 40 evolutions with zero procedural compliance discrepancies, and closed out 19 overdue maintenance items inherited from the previous rotation.',
    'f_edu': 'Completed 9 semester hours toward a Bachelor of Science in Nuclear Engineering Technology (3.8 GPA). Earned Master Training Specialist qualification.',
    'f_comm': 'FCPOA Vice President. Coordinated 5 command events and logged 40 volunteer hours across 3 community projects.',
    'f_pfa': 'Overall Excellent, most recent cycle',
  },
  'collaterals': [
    {'duty': 'Command Fitness Leader Assistant', 'detail': 'Ran 2 official PFA cycles for 112 personnel with zero administrative discrepancies; coached 4 members off the FEP roster.'},
    {'duty': 'FCPOA Vice President', 'detail': 'Organized 5 events and a fundraiser that raised $2,100 supporting command morale and 2 Sailor recognition programs.'},
    {'duty': 'Urinalysis Program Coordinator', 'detail': 'Executed 14 collection evolutions covering 340 specimens with zero chain-of-custody discrepancies.'},
  ],
}

E5_DEMO = {
  'fields': {
    'f_rate': 'ETN2', 'f_name': 'Okafor',
    'f_billet': 'Reactor Operator and Event Instructor, Reactor Controls Division',
    'f_role': 'alpo', 'f_led': '11 Sailors in the division',
    'f_reported': '2024-06-17', 'f_gained': '2024-08-05',
    'f_next': 'Watch section leader; Engineering Watch Supervisor qualification',
    'f_quals': 'Reactor Operator, Shutdown Reactor Operator, Instructor',
    'f_ews': 'Yes', 'f_cpo': 'strongest',
    'f_stood': '64 watches as Reactor Operator', 'f_watchct': '71',
    'f_newqual': 'Qualified Reactor Operator in 9 weeks, 5 weeks ahead of the division average, and immediately filled a gap that had cost the section 4 training events.',
    'f_lead': 'Led a 4-person watch team through 52 training events with zero procedural compliance discrepancies. Took 3 newly reported junior Sailors from no qualifications to their first watch station within 4 months.',
    'f_qualified': '6 junior Sailors signed off on 9 watch station qualification cards', 'f_mentored': '4',
    'f_results': '2 of 4 mentees advanced to E-5 this cycle; 1 earned Instructor qualification.',
    'f_climate': 'Sponsored 3 newly reported Sailors through check-in. Organized a weekly division study group that 11 Sailors attended.',
    'f_sme': 'Reactor plant control and instrumentation fundamentals and casualty response; division go-to for simulator fidelity questions.',
    'f_lok': 'Averaged 93% on level-of-knowledge examinations against a division average of 86%',
    'f_tshoot': 'Identified 6 simulator fidelity discrepancies before they reached students',
    'f_procs': 'Corrected 12 technical errors during the annual lesson material review.',
    'f_teach': 'Built a 30-minute instrumentation refresher now used before every reactor controls event.',
    'f_events': '52 training events', 'f_students': '138', 'f_hours': '160', 'f_lessons': '4',
    'f_rates': 'Students in events I instructed averaged 89% against an 80% site standard.',
    'f_orals': '41', 'f_newstu': '18',
    'f_boardres': 'First-attempt pass rate of 90% for students I prepared, against a division rate of 78%.',
    'f_edu': 'Completed 6 semester hours toward an associate degree in electronics technology.',
    'f_comm': 'Logged 24 volunteer hours with a local food bank.',
    'f_pfa': 'Overall Good, most recent cycle',
  },
  'collaterals': [
    {'duty': 'Division Safety Petty Officer', 'detail': 'Ran 12 monthly safety walkthroughs; closed 15 deficiencies with zero repeat findings.'},
  ],
}

TR_DEMO = {
  'fields': {
    'f_rate': 'MMN1', 'f_name': 'Ruiz', 'f_departure': 'fleet',
    'f_billet': 'Leading Instructor, Mechanical Division',
    'f_next': 'Sea duty, engineering department',
    'f_lasteval': '2025-11-15', 'f_endeval': '2026-07-31',
    'f_reported': '2023-07-10', 'f_gained': '2023-08-14',
    'f_quals': 'Engineering Watch Supervisor, Engine Room Supervisor, Instructor',
    'f_ews': 'Yes', 'f_cpo': 'strongest',
    'f_stood': '41 watches as Engineering Watch Supervisor', 'f_watchct': '41',
    'f_lead': 'Led the 12-person mechanical instructor team. Qualified 26 watchstanders across 4 watch stations during the tour; 9 advanced in rate and 2 were selected Sailor of the Quarter.',
    'f_qualified': '26 watchstanders across 4 watch stations', 'f_mentored': '9',
    'f_sme': 'Steam plant and auxiliary mechanical systems fundamentals; casualty response training design.',
    'f_procs': 'Rewrote 12 lesson plans and corrected 31 technical errors in the qualification syllabus.',
    'f_rates': 'Student exam averages in mechanical events rose from 82% to 90% over the tour.',
    'f_events': '88 training events', 'f_students': '240', 'f_orals': '75',
    'f_relief': 'Trained and fully qualified my relief 3 months before detaching.',
    'f_legacy': '7 lesson plans and 5 drill sets I wrote remain in use site-wide.',
    'f_remain': '19 watchstanders I qualified remain on watch.',
    'f_handover': 'Handed over the Mechanical Qualification Program with zero overdue records.',
    'f_award': 'Navy and Marine Corps Achievement Medal', 'f_pronoun': 'his',
  },
  'collaterals': [
    {'duty': 'Command Indoctrination Coordinator', 'detail': 'Ran 14 indoctrination classes for 96 newly reported Sailors.'},
  ],
}

VARIANTS = [
  {
    'key': 'e6', 'file': 'e6.html', 'paygrade': 'E6', 'cycle_month': 11, 'cycle_name': 'November',
    'grade_label': 'E-6', 'storage_key': 'itg-e6-bragsheet-v2',
    'title': 'ITG E-6 Brag Sheet & Eval Builder', 'h1': 'E-6 Brag Sheet & Eval Builder',
    'lede': 'For MMN1, EMN1 and ETN1 periodic evals. Fill this out with real numbers, generate a prompt for any AI chat, and check its write-up before it goes into Block 43. Print the brag sheet for your chain of command any time.',
    'formref': 'NAVPERS 1616/26 (Rev 05-2025) &nbsp;&middot;&nbsp; Periodic report ending 15 November &nbsp;&middot;&nbsp; MMN1 / EMN1 / ETN1',
    'sheet_title': 'E-6 Brag Sheet', 'file_label': 'Brag Sheet', 'pdf_meta': 'NAVPERS 1616/26 BLOCK 43 WORKSHEET',
    'next_sub': 'Feeds the closing line. LPO, instructor duty, a specific billet.',
    'lead_callout': 'The write-up opens on leadership, so this section carries more weight than anything else on the sheet. Be specific about who you developed and what happened to them.',
    'tech_hint': 'Professional Knowledge trait',
    'demo': E6_DEMO,
  },
  {
    'key': 'e5', 'file': 'e5.html', 'paygrade': 'E5', 'cycle_month': 3, 'cycle_name': 'March',
    'grade_label': 'E-5', 'storage_key': 'itg-e5-bragsheet-v1',
    'title': 'ITG E-5 Brag Sheet & Eval Builder', 'h1': 'E-5 Brag Sheet & Eval Builder',
    'lede': 'For MMN2, EMN2 and ETN2 periodic evals. Fill this out with real numbers, generate a prompt for any AI chat, and check its write-up before it goes into Block 43. Print the brag sheet for your chain of command any time.',
    'formref': 'NAVPERS 1616/26 (Rev 05-2025) &nbsp;&middot;&nbsp; Periodic report ending 15 March &nbsp;&middot;&nbsp; MMN2 / EMN2 / ETN2',
    'sheet_title': 'E-5 Brag Sheet', 'file_label': 'Brag Sheet', 'pdf_meta': 'NAVPERS 1616/26 BLOCK 43 WORKSHEET',
    'next_sub': 'Feeds the closing line. Watch section leader, a higher watch station, instructor duty.',
    'lead_callout': 'The write-up opens on leadership. At E-5 that means deckplate leadership: the watch team you ran, the juniors you trained and qualified, the students you carried through events. Be specific about what happened to them.',
    'tech_hint': 'Qualification progress counts here',
    'demo': E5_DEMO,
  },
  {
    'key': 'transfer', 'file': 'transfer.html', 'paygrade': '',
    'grade_label': 'E-5/E-6', 'storage_key': 'itg-transfer-bragsheet-v1',
    'title': 'ITG Transfer & Separation Brag Sheet', 'h1': 'Transfer & Separation Brag Sheet',
    'lede': 'For E-5s and E-6s detaching from ITG &mdash; back to the fleet, to other orders, or out of the Navy. One worksheet, three outputs: your detachment eval, an End of Tour award package, and civilian r&eacute;sum&eacute; bullets if you are leaving the Navy.',
    'formref': 'NAVPERS 1616/26 &nbsp;&middot;&nbsp; Detachment of Individual &nbsp;&middot;&nbsp; MMN2 / EMN2 / ETN2 / MMN1 / EMN1 / ETN1',
    'sheet_title': 'Transfer Brag Sheet', 'file_label': 'Transfer Brag Sheet', 'pdf_meta': 'DETACHMENT OF INDIVIDUAL WORKSHEET',
    'next_sub': '',
    'lead_callout': 'The write-up opens on leadership across the whole tour. Be specific about who you developed and what happened to them.',
    'tech_hint': 'Professional Knowledge trait',
    'demo': TR_DEMO,
  },
]

def main(out):
    os.makedirs(out, exist_ok=True)
    for v in VARIANTS:
        open(os.path.join(out, v['file']), 'w', encoding='utf-8').write(worksheet(v))
    open(os.path.join(out, 'index.html'), 'w', encoding='utf-8').write(read(P('parts', 'landing.html')))
    open(os.path.join(out, 'demo.html'), 'w', encoding='utf-8').write(
        '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">'
        '<meta http-equiv="refresh" content="0; url=e6.html?demo">'
        '<title>Demo</title></head><body><a href="e6.html?demo">Open the demo</a></body></html>\n')
    json.dump({
        'name': 'ITG Eval Toolkit', 'short_name': 'ITG Eval',
        'description': 'Brag sheets, AI eval prompts and a Block 43 checker for ITG E-5s and E-6s.',
        'start_url': './index.html', 'scope': './', 'display': 'standalone',
        'orientation': 'portrait-primary', 'background_color': '#F6F6F3', 'theme_color': '#242A31',
        'icons': [{'src': 'icon-192.png', 'sizes': '192x192', 'type': 'image/png', 'purpose': 'any'},
                  {'src': 'icon-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'any'}],
    }, open(os.path.join(out, 'manifest.json'), 'w'), indent=2)
    for extra in ('prompt-template.md', 'README.md'):
        if os.path.exists(P(extra)): shutil.copy(P(extra), os.path.join(out, extra))
    for icon in ('apple-touch-icon.png', 'icon-192.png', 'icon-512.png'):
        src = P('icons', icon)
        if os.path.exists(src): shutil.copy(src, os.path.join(out, icon))
    print('built', sorted(os.listdir(out)))

if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else P('..', 'site'))
