// Senatla acceptance criteria. No credentials, live IDs or test results in the registry.
export const brianChecks = [
  [
    "Target",
    "Match Android model, OS, browser, build and backend. Use only a designated synthetic roster."
  ],
  [
    "Keyboard and touch",
    "Verify portrait and landscape with keyboard open and closed. Scroll to submit and complete sign-in with one touch. Check viewport edges."
  ],
  [
    "Identity",
    "Use the site manager UAT alias. Verify authenticated route and role. Never log credentials."
  ],
  [
    "Readiness",
    "Select the synthetic site by ID, refresh, verify selection and zero referrals. An unready operational site must remain blocked."
  ],
  [
    "Location retry",
    "Deny GPS, verify a visible error and no continuation, retry on the same site. Record native permission and simulated GPS separately."
  ],
  [
    "Briefing gate",
    "Attempt attendance before briefing. Require zero rows, complete the briefing and check unlock. Repeat after changing date or site."
  ],
  [
    "Roster isolation",
    "Verify exactly five synthetic workers from the selected site and no other roster on load and reload."
  ],
  [
    "Camera",
    "Cancel and reopen native camera. Capture only a marked test card. Check orientation, location and row attachment. File injection alone is partial."
  ],
  [
    "Attendance",
    "Record four absences with reasons, one comment and one present. Check one present, four absent and none pending."
  ],
  [
    "Workshop",
    "Add a synthetic package, workstation and handover. Check package and note after reload."
  ],
  [
    "Signature",
    "Empty sign-off disabled. Draw a test mark, clear, confirm disabled again and redraw. Never sign an operational register."
  ],
  [
    "Delivery",
    "Submit once. Verify one accepted submission, attempt one, five matching attendance records and one site-day. Recheck after reload."
  ],
  [
    "Session exit",
    "Wait for confirmed logout. Back and direct site-manager navigation must both deny access."
  ],
  [
    "Office review",
    "Check Recovery for one accepted row matching the synthetic site and date in an office session."
  ],
  [
    "Independent receipt",
    "Verify a separate authenticated office session, matching receipt, backend submitter identity and uniqueness. Reject local-demo and generic identities."
  ]
].map(([dimension,criteria],i)=>({
  id:'BR'+String(i+1).padStart(2,'0'), audience:'Site manager and office', dimension,
  criteria, devices:i>=13?'Android + independent office browser':'Physical Android',
  testFile:'Device check + server/tests/brian.test.mjs (evidence validation)'
}))

export function evaluateBrian(e) {
  const yes = x => x === true
  const same = (a,b) => typeof a === 'string' && a.length>0 && a===b
  const receipt = e.receipt ?? {}
  const checks = [
    e.physical && e.buildVerified && e.synthetic,
    e.oneTouch && e.portrait && e.landscape && e.keyboardReachable,
    e.authenticated && e.role==='site',
    e.synthetic && e.selectionRetained && e.referrals===0 && e.continueEnabled && e.operationalBlocked,
    e.nativeDenied && e.errorVisible && e.retry && e.locationVerified,
    e.lockedBefore && e.unlockedAfter && e.siteDateGuard,
    e.roster===5 && e.foreignRows===0 && e.reloadRoster===5,
    e.cameraCancelled && e.nativeCapture && e.orientation && e.attached,
    e.present===1 && e.absent===4 && e.pending===0 && e.reasons===4,
    e.packageSaved && e.handoverReloaded,
    e.blankDisabled && e.clearedDisabled && e.redrawn,
    e.synthetic && receipt.count===1 && receipt.attempts===1 && receipt.accepted && receipt.rows===5 && receipt.days===1 && e.reloadVerified,
    e.signedOut && e.backDenied && e.directDenied,
    e.officeRole && e.officeCount===1 && e.officeAccepted && same(e.site,e.officeSite) && same(e.day,e.officeDay),
    e.separateSession && e.backend==='supabase' && same(e.actor,receipt.actor) && e.actor!=='local-site-user' && same(e.site,receipt.site) && same(e.day,receipt.day)
  ].map(yes)
  checks[14] = checks[14] && checks[11] && checks[13]
  return Object.fromEntries(brianChecks.map(({id},i)=>[id,checks[i]?'pass':'hold']))
}