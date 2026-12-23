// Language of the console's frame (12.11): English, Gujarati and Hindi, from dictionaries kept in this file, so the
// switch works with no internet. Translated: the menu, the top bar, page titles, section tabs, page purposes and
// the common states. Records, figures, names of documents and statutory text stay in the language they were written
// in: a resolution is quoted, not translated. Draft translations, pending review by native speakers in the
// university (the Account page says so). Unknown strings fall back to English.

const KEY = "bu-lang";
export const LANGS = [
  { code: "en", name: "English", short: "EN" },
  { code: "gu", name: "ગુજરાતી", short: "ગુ" },
  { code: "hi", name: "हिन्दी", short: "हि" },
];

const GU = {
  // 14.5: NAAC Basic (binary) Accreditation, draft framework
  "Basic Accreditation (draft)": "મૂળભૂત માન્યતા (ડ્રાફ્ટ)", "Carry over": "સીધું લઈ શકાય", "Partly held": "આંશિક ઉપલબ્ધ", "New data": "નવો ડેટા",
  "Coverage": "આવરણ", "Mapping": "મેપિંગ", "Attributes": "ગુણધર્મો", "Relations": "સંબંધ", "Attribute": "ગુણધર્મ", "Relation": "સંબંધ",
  "Cycle 1 metric": "Cycle 1 મેટ્રિક", "Cycle 1 metrics ready": "તૈયાર Cycle 1 મેટ્રિક્સ", "What to add or change": "શું ઉમેરવું કે બદલવું",
  "Counting window": "ગણતરીનો સમયગાળો", "Cycle 1 metrics that hold the data": "આ ડેટા ધરાવતાં Cycle 1 મેટ્રિક્સ", "Draft metrics": "ડ્રાફ્ટ મેટ્રિક્સ", "Not used": "ઉપયોગમાં નથી",
  // 13.5: Executive greeting & collapsible sidebar rail
  "Good morning": "શુભ પ્રભાત", "Good afternoon": "શુભ બપોર", "Good evening": "શુભ સાંજ",
  "Collapse sidebar": "સાઇડબાર સંકેલો", "Expand sidebar": "સાઇડબાર વિસ્તારો",
  // 14.4: Smart intake & version control
  "Smart intake": "સ્માર્ટ ઇન્ટેક", "Analyze & preview diff": "વિશ્લેષણ અને ફેરફાર જુઓ", "Roll back version": "અગાઉનું વર્ઝન પાછું લાવો",
  "Consolidated report": "એકત્રિત અહેવાલ", "Rollback & recovery": "રોલબેક અને પુનઃપ્રાપ્તિ", "Upload & diff preview": "અપલોડ અને ફેરફાર પૂર્વાવલોકન",
  "Data & checkpoints": "ડેટા અને ચેકપોઇન્ટ્સ", "Check file & preview": "ફાઇલ તપાસો અને પૂર્વાવલોકન જુઓ", "Templates & checkpoints": "ટેમ્પલેટ્સ અને ચેકપોઇન્ટ્સ",
  "Multi-year trends & schools": "બહુ-વર્ષીય વલણો અને શાળાઓ", "Accreditation & quality pulse": "એક્રેડિટેશન અને ગુણવત્તા સ્થિતિ", "Trends & analytics": "વલણો અને વિશ્લેષણ",
  // 13.4: Home & pagination UI strings
  "Previous": "પહેલાંનું", "Next": "આગળ", "Page": "પાનુ", "Clear": "સ્વચ્છ",
  // 13.3: Courses workbench, Home and Inbox full translation keys
  "Course summary": "અભ્યાસક્રમ સારાંશ", "Waiting on your desk": "તમારા ટેબલ પર બાકી", "Resolutions acted on": "ઠરાવો પર કાર્યવાહી",
  "Open institutional tasks": "ચાલુ સંસ્થાકીય કાર્યો", "Shared figures": "વહેંચાયેલા આંકડા", "Needs a decision": "નિર્ણયની જરૂર",
  "Schools at a glance": "શાળાઓ એક નજરે", "Upcoming statutory horizon": "આગામી વૈધાનિક સમયપત્રક", "All rules": "બધા નિયમો",
  "Inspect": "તપાસો", "Council calendar": "પરિષદ કેલેન્ડર", "Open full Inbox": "સંપૂર્ણ ઇનબોક્સ ખોલો",
  "Overdue items": "મુદત વીતેલ કાર્યો", "Due in 7 days": "7 દિવસમાં બાકી", "Signatures & approvals": "સહી અને મંજૂરી",
  "Desk summary": "ટેબલ સારાંશ", "Next council sittings": "આગામી પરિષદ બેઠકો", "Statutory calendar ahead (90 days)": "આગામી 90 દિવસનું વૈધાનિક કેલેન્ડર",
  // 13.2: navigation, inbox buckets, home and attachment controls
  "All": "બધું", "Overdue": "મુદત વીતેલ", "This week": "આ અઠવાડિયે", "Due this week": "આ અઠવાડિયે બાકી",
  "Later & Ongoing": "પછી અને ચાલુ", "Other terms": "અન્ય સત્રો", "Signatures & reviews": "સહી અને સમીક્ષા",
  "Buckets": "વિભાગો", "Most urgent first": "સૌથી તાકીદનું પહેલાં", "Team & tasks": "ટીમ અને કાર્યો",
  "Back": "પાછળ", "Preview": "પૂર્વદર્શન", "Proof PDF": "પુરાવો PDF", "Download PDF": "PDF ડાઉનલોડ", "Preview PDF": "PDF પૂર્વદર્શન",
  "Checks": "ચકાસણીઓ", "Entry and proof": "નોંધ અને પુરાવો", "Event": "ઘટના", "Latest 200, checked here": "તાજેતરની 200, અહીં ચકાસેલી", "Credits across the listed courses": "યાદીના અભ્યાસક્રમોની કુલ ક્રેડિટ", "Workload by school": "શાળાવાર કાર્યભાર",
  "Executive tour": "કાર્યકારી પ્રવાસ",
  // 14.0: stage 4 registers, connectors and sittings
  "Attendance": "હાજરી", "By category": "શ્રેણી પ્રમાણે", "By grade": "ગ્રેડ પ્રમાણે", "Categories": "શ્રેણીઓ", "Code": "કોડ", "Coming first": "આગામી પહેલાં", "Course": "અભ્યાસક્રમ", "Course grades": "અભ્યાસક્રમના ગ્રેડ", "Details and agenda": "વિગતો અને કાર્યસૂચિ", "Enrolment number": "નોંધણી નંબર", "Extract": "અર્ક", "Grades": "ગ્રેડ", "Highest grade point": "સૌથી વધુ ગ્રેડ પોઇન્ટ", "Lowest attendance": "સૌથી ઓછી હાજરી", "Marks": "ગુણ", "Minutes": "કાર્યવૃત્ત", "Most credits": "સૌથી વધુ ક્રેડિટ", "Officers": "અધિકારીઓ", "Pipeline": "પ્રક્રિયા ક્રમ", "Rollback": "પાછું ફેરવવું", "Semesters": "સત્રો", "Signatures": "સહીઓ", "Where each body stands": "દરેક મંડળ ક્યાં છે", "Any grade": "કોઈપણ ગ્રેડ", "Any attendance": "કોઈપણ હાજરી", "Every stage": "દરેક તબક્કો", "Every body": "દરેક મંડળ", "Any officer": "કોઈપણ અધિકારી", "Any record": "કોઈપણ દસ્તાવેજ", "Any event": "કોઈપણ ઘટના", "Any dataset": "કોઈપણ ડેટાસેટ", "Every programme": "દરેક કાર્યક્રમ", "Any category": "કોઈપણ શ્રેણી", "Any semester": "કોઈપણ સત્ર",
  "Whole team": "આખી ટીમ", "Any state": "કોઈપણ સ્થિતિ", "Any data": "કોઈપણ ડેટા", "All areas": "બધાં ક્ષેત્રો", "Four questions for the leadership": "નેતૃત્વ માટે ચાર પ્રશ્નો", "Seniority": "વરિષ્ઠતા", "Your team's tasks": "તમારી ટીમનાં કાર્યો", "Datasets": "ડેટાસેટ", "Order": "ક્રમ",
  // 14.0-d: workbenches, the data hub, the brief and the team
  "AI drafts": "AI મુસદ્દા", "AI requests": "AI વિનંતીઓ", "Access and DPDP": "પ્રવેશ અને DPDP", "Accreditation and ranking": "માન્યતા અને રેન્કિંગ", "Anomalies": "વિસંગતિઓ", "Anomaly rules": "વિસંગતિ નિયમો", "Applications": "અરજીઓ", "Batch": "બેચ", "By date": "તારીખ પ્રમાણે", "By framework": "માળખા પ્રમાણે", "By school and criterion": "શાળા અને માપદંડ પ્રમાણે", "Calculation": "ગણતરી", "Can we trust the figures": "શું આંકડા પર ભરોસો રાખી શકાય", "Catalogue": "સૂચિ", "Changes": "ફેરફારો", "Completeness": "સંપૂર્ણતા", "Connector runs": "કનેક્ટર ચાલ", "Connectors": "કનેક્ટર", "Contact": "સંપર્ક", "Courses and credits": "અભ્યાસક્રમો અને ક્રેડિટ", "Criteria": "માપદંડો", "Data custody": "ડેટા સંરક્ષણ", "Data hub": "ડેટા કેન્દ્ર", "Dataset": "ડેટાસેટ", "Degree and placement": "પદવી અને પ્લેસમેન્ટ", "Details": "વિગતો", "Domains": "ક્ષેત્રો", "Due first": "પહેલાં બાકી", "Enrolment by year": "વર્ષવાર નોંધણી", "Extended Profile": "વિસ્તૃત પ્રોફાઇલ", "Figure": "આંકડો", "Fingerprint": "ફિંગરપ્રિન્ટ", "Five years": "પાંચ વર્ષ", "Frameworks": "માળખાં", "From source to return": "સ્રોતથી રિટર્ન સુધી", "Governance and workload": "શાસન અને કાર્યભાર", "Graduate": "સ્નાતક", "Graduates by year": "વર્ષવાર સ્નાતકો", "Grants, publications, patents and ventures, each entered with its proof, for the year in the ribbon.": "અનુદાન, પ્રકાશનો, પેટન્ટ અને સાહસો, દરેક તેના પુરાવા સાથે, રિબનમાંના વર્ષ માટે.", "How the score is made": "ગુણ કેવી રીતે બને છે", "Inputs and origins": "ઇનપુટ અને સ્રોત", "Kinds": "પ્રકારો", "Last paper, latest first": "છેલ્લું પેપર, નવું પહેલાં", "Latest change first": "નવો ફેરફાર પહેલાં", "Latest first": "નવું પહેલાં", "Lineage": "વંશાવળી", "Load by report": "અહેવાલ પ્રમાણે ભાર", "Matrix": "મેટ્રિક્સ", "Narrative": "વર્ણન", "Open": "ખોલો", "Parts": "ભાગો", "Parts and criteria": "ભાગો અને માપદંડો", "Personal data": "વ્યક્તિગત ડેટા", "Posts": "પદો", "Programme, A to Z": "કાર્યક્રમ, A થી Z", "Quality by school": "શાળાવાર ગુણવત્તા", "Record": "દસ્તાવેજ", "Record and consent": "દસ્તાવેજ અને સંમતિ", "Register": "રજિસ્ટર", "Result": "પરિણામ", "Roles": "ભૂમિકાઓ", "Schools": "શાળાઓ", "Sessions": "સત્રો", "Severities": "ગંભીરતા", "Show": "બતાવો", "Snapshots": "સ્નેપશોટ", "Source states": "સ્રોત સ્થિતિ", "Stages": "તબક્કાઓ", "States": "સ્થિતિઓ", "Statuses": "સ્થિતિ", "Summary": "સારાંશ", "Task": "કાર્ય", "Text": "લખાણ", "Title, A to Z": "શીર્ષક, A થી Z", "Today": "આજે", "Types": "પ્રકારો", "Units": "એકમો", "University and central offices": "યુનિવર્સિટી અને કેન્દ્રીય કચેરીઓ", "Value for the year": "વર્ષ માટેનું મૂલ્ય", "What happens": "શું થાય છે", "What it found": "તેને શું મળ્યું", "What the console holds": "કન્સોલમાં શું છે", "Where figures come from": "આંકડા ક્યાંથી આવે છે", "Year by year": "વર્ષવાર",
  // 14.0: the context ribbon
  "Reset": "ફરી ગોઠવો", "Published figures": "પ્રકાશિત આંકડા", "Live registers": "ચાલુ રજિસ્ટર", "Not started": "શરૂ થયું નથી",
  // 12.18: the rebuilt frame
  "Home": "હોમ", "Inbox": "ઇનબોક્સ", "Academic year": "શૈક્ષણિક વર્ષ", "Semester": "સત્ર", "School": "શાળા", "Year": "વર્ષ", "Odd, July to December": "વિષમ, જુલાઈથી ડિસેમ્બર", "Even, January to June": "સમ, જાન્યુઆરીથી જૂન", "Whole year": "આખું વર્ષ", "What you are looking at": "તમે શું જોઈ રહ્યા છો", "Custodian of the university's data. May assign work to any post.": "યુનિવર્સિટીના ડેટાના સંરક્ષક. કોઈપણ પદને કાર્ય સોંપી શકે.", "Go to Home": "હોમ પર જાઓ", "My desk": "મારું ટેબલ", "Tasks": "કાર્યો", "Faculty and research": "અધ્યાપકો અને સંશોધન", "Administration": "વહીવટ", "The institution at a glance": "સંસ્થા એક નજરે", "Programmes and courses": "કાર્યક્રમો અને અભ્યાસક્રમો", "Examinations and results": "પરીક્ષાઓ અને પરિણામો", "Enrolment and records": "નોંધણી અને દસ્તાવેજો", "Placements and alumni": "પ્લેસમેન્ટ અને ભૂતપૂર્વ વિદ્યાર્થીઓ", "Incubation and events": "ઇન્ક્યુબેશન અને કાર્યક્રમો", "NIRF and AISHE": "NIRF અને AISHE", "NBA and NABH": "NBA અને NABH", "Signed ledger": "સહી કરેલ ખાતાવહી", "Evidence vault": "પુરાવા ભંડાર", "Accounts and access": "ખાતાં અને પ્રવેશ", "Institution settings": "સંસ્થાની સેટિંગ્સ", "Imports and backups": "આયાત અને બેકઅપ",
  // 12.17: the map
  "Academics and NEP": "શિક્ષણ અને NEP", "Brief": "સારાંશ", "Command centre": "આદેશ કેન્દ્ર", "Credit structure": "ક્રેડિટ માળખું", "Data and reconciliation": "ડેટા અને મેળવણી", "Faculty roster": "અધ્યાપક યાદી", "Governance": "શાસન", "Leadership brief": "નેતૃત્વ સારાંશ", "My queue": "મારી કતાર", "NEP 2020": "NEP 2020", "NEP to NAAC links": "NEP થી NAAC જોડાણ", "Queue": "કતાર", "Records and ledger": "દસ્તાવેજો અને ખાતાવહી", "Reports": "અહેવાલો", "Resolutions and action taken": "ઠરાવો અને લેવાયેલ પગલાં", "SSR and DVV": "SSR અને DVV", "Sittings": "બેઠકો", "Statutory bodies": "વૈધાનિક મંડળો", "Students and research": "વિદ્યાર્થીઓ અને સંશોધન", "groups": "જૂથો", "Help": "મદદ", "Your queue": "તમારી કતાર", "Demonstration sandbox": "નિદર્શન સેન્ડબોક્સ",
  // 12.15: accreditation areas, new screens
  "Annual AQAR": "વાર્ષિક AQAR", "DVV and NEP links": "DVV અને NEP જોડાણ", "Dossier": "દસ્તાવેજ સંપુટ", "IQAC data engine": "IQAC ડેટા એન્જિન", "Metrics": "માપદંડ", "NAAC cycle": "NAAC ચક્ર", "NABH (hospital)": "NABH (હોસ્પિટલ)", "Privacy and grievance": "ગોપનીયતા અને ફરિયાદ", "Rankings and boards": "રેન્કિંગ અને મંડળો", "Readiness": "તૈયારી", "SSR values": "SSR મૂલ્યો", "Simulator": "સિમ્યુલેટર", "What-if simulator": "જો-તો સિમ્યુલેટર", "Move a decision and see the computed NAAC and NIRF parts move. A projection, never a promise of a grade or rank.": "નિર્ણય બદલો અને ગણતરીથી મળતા NAAC અને NIRF ભાગો કેવી રીતે બદલાય છે તે જુઓ. આ અનુમાન છે, ગ્રેડ કે ક્રમનું વચન નથી.", "NIRF and AISHE for the university; NBA for the Faculty of Technology's programmes; NABH for the dental teaching hospital only.": "યુનિવર્સિટી માટે NIRF અને AISHE; ટેકનોલોજી વિદ્યાશાખાના કાર્યક્રમો માટે NBA; NABH ફક્ત દંત શિક્ષણ હોસ્પિટલ માટે.", "One set of figures for every return: readiness by framework, contradictions to settle, the crosswalk, and the evidence review queue.": "દરેક રિટર્ન માટે આંકડાનો એક જ સમૂહ: માળખા મુજબ તૈયારી, ઉકેલવાના વિરોધાભાસ, ક્રોસવોક અને પુરાવા સમીક્ષા કતાર.", "The NAAC Health Sciences manual (it applies because the university runs a dental teaching hospital), covering all six faculties: the annual AQAR, the metrics, the Cycle 1 SSR against DVV, NEP links and the dossier.": "NAAC આરોગ્ય વિજ્ઞાન માર્ગદર્શિકા (યુનિવર્સિટી દંત શિક્ષણ હોસ્પિટલ ચલાવે છે તેથી લાગુ), છએ વિદ્યાશાખાઓ સહિત: વાર્ષિક AQAR, માપદંડ, ચક્ર 1 નો SSR વિરુદ્ધ DVV, NEP જોડાણ અને દસ્તાવેજ સંપુટ.", "Demonstration": "નિદર્શન", "sections": "વિભાગો", "Contradictions to settle before a validator finds them": "ચકાસણીકર્તા શોધે તે પહેલાં ઉકેલવાના વિરોધાભાસ", "One figure, every return": "એક વાર દાખલ, બધે ઉપયોગ", "Accreditation position by NAAC criterion": "NAAC માપદંડ મુજબ માન્યતા સ્થિતિ", "Where the next marks come from": "આગળના ગુણ ક્યાંથી આવશે", "Who is carrying what": "કોણ શું સંભાળે છે", "Action taken on council resolutions": "પરિષદના ઠરાવો પર લેવાયેલ પગલાં", "Early warnings": "પ્રારંભિક ચેતવણીઓ", "Scenario: what a decision would change": "પરિદૃશ્ય: નિર્ણયથી શું બદલાશે", "Gazetting: two signatures": "રાજપત્ર: બે સહીઓ", "Reporting line": "અહેવાલ રેખા", "Officer credentials": "અધિકારી ઓળખ", "Role demonstration": "ભૂમિકા નિદર્શન", "Sign in": "પ્રવેશ કરો", "Assign a task": "કાર્ય સોંપો", "Print the brief": "સારાંશ છાપો", "Notifications": "સૂચનાઓ",
  // 12.14: menu groups, new areas and sections
  "Executive brief": "કાર્યકારી સારાંશ", "Team and tasks": "ટીમ અને કાર્યો", "Accreditation (IQAC)": "માન્યતા (IQAC)", "All tasks": "બધાં કાર્યો", "Assigned by me": "મેં સોંપેલાં", "Faculties and staff": "વિદ્યાશાખાઓ અને સ્ટાફ", "Grievance and privacy": "ફરિયાદ અને ગોપનીયતા", "Ledger and security": "ખાતાવહી અને સુરક્ષા", "My tasks": "મારાં કાર્યો", "My team": "મારી ટીમ", "Organisation": "સંસ્થા માળખું", "Quality directives": "ગુણવત્તા નિર્દેશો", "Rankings and NBA": "રેન્કિંગ અને NBA", "Resolutions and ATRs": "ઠરાવો અને ATR", "Waiting for me": "મારી રાહ જોતાં", "Executive": "કાર્યકારી", "Statutory governance": "વૈધાનિક શાસન", "Academics and students": "શિક્ષણ અને વિદ્યાર્થીઓ", "Research and accreditation": "સંશોધન અને માન્યતા", "Registers and operations": "રજિસ્ટર અને કામગીરી", "NAAC metrics": "NAAC માપદંડ", "Projection and what-if": "અનુમાન અને જો-તો", "Ledger": "ખાતાવહી", "Security log": "સુરક્ષા નોંધ",
  // menu and frame
  "My work": "મારું કાર્ય", "Councils": "પરિષદો", "Academics": "શૈક્ષણિક", "Students": "વિદ્યાર્થીઓ", "Accreditation": "માન્યતા",
  "Research": "સંશોધન", "Events and outreach": "કાર્યક્રમો અને જનસંપર્ક", "Compliance": "અનુપાલન", "Records": "દસ્તાવેજો", "System": "સિસ્ટમ",
  "Walkthrough": "માર્ગદર્શિત પ્રવાસ", "Your account": "તમારું ખાતું", "Search": "શોધો", "Assign": "સોંપો", "Ask": "પૂછો", "Menu": "મેનુ",
  "Whole university": "સમગ્ર યુનિવર્સિટી", "Skip to content": "મુખ્ય સામગ્રી પર જાઓ", "Loading…": "લોડ થઈ રહ્યું છે…", "Language": "ભાષા",
  "Checking ledger…": "ખાતાવહી તપાસાઈ રહી છે…", "Ledger verified": "ખાતાવહી ચકાસાઈ", "Ledger mismatch": "ખાતાવહીમાં મેળ નથી",
  "Ledger not checked": "ખાતાવહી તપાસાઈ નથી", "Switch to the dark theme": "ઘેરી થીમ પર જાઓ", "Switch to the light theme": "આછી થીમ પર જાઓ",
  "Demonstration mode: sample records, signed in by role, on this computer only.": "નિદર્શન સ્થિતિ: નમૂનાના રેકોર્ડ, ભૂમિકા દ્વારા પ્રવેશ, ફક્ત આ કમ્પ્યુટર પર.",
  "This page could not be loaded": "આ પાનું લોડ થઈ શક્યું નથી", "Try again": "ફરી પ્રયાસ કરો", "Go to My work": "મારા કાર્ય પર જાઓ",
  // page titles
  "Quality and accreditation": "ગુણવત્તા અને માન્યતા",
  // section tabs
  "Overview": "ઝાંખી", "Calendar": "કેલેન્ડર", "Bodies": "મંડળો", "Resolutions": "ઠરાવો", "Action taken": "લેવાયેલ પગલાં", "Committees": "સમિતિઓ",
  "Agenda proposals": "કાર્યસૂચિ પ્રસ્તાવો", "Monthly report": "માસિક અહેવાલ", "Programmes": "અભ્યાસક્રમો", "Courses": "વિષયો",
  "Credits (NEP 2020)": "ક્રેડિટ (NEP 2020)", "Credits and ABC": "ક્રેડિટ અને ABC", "Outcomes": "પરિણામલક્ષી ઉદ્દેશો", "Timetable": "સમયપત્રક",
  "Faculty": "અધ્યાપકો", "Faculties": "વિદ્યાશાખાઓ", "NEP return": "NEP અહેવાલ", "Indian Knowledge Systems": "ભારતીય જ્ઞાન પરંપરા",
  "Admissions": "પ્રવેશ", "Student records": "વિદ્યાર્થી રેકોર્ડ", "Examinations": "પરીક્ષાઓ", "Results and degrees": "પરિણામ અને પદવી",
  "Placements": "પ્લેસમેન્ટ", "Alumni": "ભૂતપૂર્વ વિદ્યાર્થીઓ", "Retention": "જાળવણી", "Consent": "સંમતિ", "Crosswalk": "આંતર-માળખું સરખામણી",
  "NEP and NAAC links": "NEP અને NAAC જોડાણો", "Projection": "અંદાજ", "Directives": "નિર્દેશો", "NAAC dossier": "NAAC ફાઇલ",
  "Grants": "અનુદાન", "Publications": "પ્રકાશનો", "Patents": "પેટન્ટ", "Incubation": "ઇન્ક્યુબેશન", "Events": "કાર્યક્રમો",
  "Campaigns": "અભિયાનો", "Enquiries": "પૂછપરછ", "Statutory calendar": "વૈધાનિક કેલેન્ડર", "Data protection": "ડેટા સુરક્ષા",
  "Grievances": "ફરિયાદો", "Statutes and policies": "કાનૂનો અને નીતિઓ", "Disclosures": "જાહેરાતો", "Dispatch": "રવાનગી",
  "Evidence": "પુરાવા", "Ledger": "ખાતાવહી", "Accounts": "ખાતાઓ", "Set-up": "ગોઠવણ", "Devices": "ઉપકરણો", "Backups": "બેકઅપ",
  "Reminders": "સ્મૃતિપત્રો", "Security log": "સુરક્ષા નોંધ", "Data health": "ડેટાની સ્થિતિ", "Import": "આયાત", "Measures": "માપદંડો",
  "Year plan": "વાર્ષિક યોજના",
  // page purposes
  "Sittings from notice to gazetted minutes, and the action taken on every resolution.": "સૂચનાથી પ્રકાશિત કાર્યવૃત્ત સુધીની બેઠકો, અને દરેક ઠરાવ પર લેવાયેલ પગલાં.",
  "Programmes, courses and their credit structures under NEP 2020, outcomes, the timetable, faculty, the state NEP return and the six faculties.":
    "NEP 2020 હેઠળ અભ્યાસક્રમો, વિષયો અને તેમનું ક્રેડિટ માળખું, પરિણામલક્ષી ઉદ્દેશો, સમયપત્રક, અધ્યાપકો, રાજ્યનો NEP અહેવાલ અને છ વિદ્યાશાખાઓ.",
  "Admissions against seats, individual student records under the DPDP Act, examinations, results, credits to the Academic Bank of Credits, and placements.":
    "બેઠકો સામે પ્રવેશ, DPDP કાયદા હેઠળ વિદ્યાર્થીના વ્યક્તિગત રેકોર્ડ, પરીક્ષાઓ, પરિણામો, એકેડેમિક બેન્ક ઓફ ક્રેડિટ્સમાં ક્રેડિટ, અને પ્લેસમેન્ટ.",
  "NAAC (Health Sciences manual), NIRF, NBA and NABH: work assigned and approved by a second officer, and returns built from one set of figures.":
    "NAAC (આરોગ્ય વિજ્ઞાન માર્ગદર્શિકા), NIRF, NBA અને NABH: સોંપાયેલું અને બીજા અધિકારી દ્વારા મંજૂર થયેલું કાર્ય, અને એક જ આંકડાઓમાંથી બનેલા અહેવાલો.",
  "Grants, publications, patents and ventures, each entered with its proof.": "અનુદાન, પ્રકાશનો, પેટન્ટ અને સાહસો, દરેક તેના પુરાવા સાથે નોંધાયેલું.",
  "Institutional events, outreach campaigns and admission enquiries.": "સંસ્થાના કાર્યક્રમો, જનસંપર્ક અભિયાનો અને પ્રવેશ પૂછપરછ.",
  "Every recurring statutory duty with its owner and due date, data protection under the DPDP Act, grievances, and policies.":
    "દરેક નિયમિત વૈધાનિક ફરજ તેના જવાબદાર અને નિયત તારીખ સાથે, DPDP કાયદા હેઠળ ડેટા સુરક્ષા, ફરિયાદો અને નીતિઓ.",
  "Correspondence, the evidence vault, and the signed ledger of every institutional change.": "પત્રવ્યવહાર, પુરાવા ભંડાર, અને સંસ્થાના દરેક ફેરફારની સહી કરેલી ખાતાવહી.",
  "Set-up, accounts, the devices signed in, nightly backups with restore tests, and reminders.": "ગોઠવણ, ખાતાઓ, પ્રવેશેલાં ઉપકરણો, પુનઃસ્થાપન પરીક્ષણ સાથે રાત્રિ બેકઅપ, અને સ્મૃતિપત્રો.",
};

const HI = {
  // 13.5: Executive greeting & collapsible sidebar rail
  "Good morning": "सुप्रभात", "Good afternoon": "शुभ दोपहर", "Good evening": "शुभ संध्या",
  "Collapse sidebar": "साइडबार समेटें", "Expand sidebar": "साइडबार फैलाएँ",
  // 14.4: Smart intake & version control
  "Smart intake": "स्मार्ट इनटेक", "Analyze & preview diff": "विश्लेषण और बदलाव देखें", "Roll back version": "पिछला संस्करण वापस लाएँ",
  "Consolidated report": "समेकित रिपोर्ट", "Rollback & recovery": "रोलबैक और रिकवरी", "Upload & diff preview": "अपलोड और बदलाव पूर्वावलोकन",
  "Data & checkpoints": "डेटा और चेकपॉइंट्स", "Check file & preview": "फ़ाइल जाँचें और पूर्वावलोकन देखें", "Templates & checkpoints": "टेम्पलेट्स और चेकपॉइंट्स",
  "Multi-year trends & schools": "बहु-वर्षीय रुझान और स्कूल", "Accreditation & quality pulse": "प्रत्यायन और गुणवत्ता स्थिति", "Trends & analytics": "रुझान और विश्लेषण",
  // 13.4: Home & pagination UI strings
  "Previous": "पिछला", "Next": "अगला", "Page": "पृष्ठ", "Clear": "स्पष्ट",
  // 13.3: Courses workbench, Home and Inbox full translation keys
  "Course summary": "पाठ्यक्रम सारांश", "Waiting on your desk": "आपकी मेज़ पर लंबित", "Resolutions acted on": "संकल्पों पर कार्रवाई",
  "Open institutional tasks": "सक्रिय संस्थागत कार्य", "Shared figures": "साझा आँकड़े", "Needs a decision": "निर्णय की आवश्यकता",
  "Schools at a glance": "स्कूल एक नज़र में", "Upcoming statutory horizon": "आगामी वैधानिक समयरेखा", "All rules": "सभी नियम",
  "Inspect": "जाँचें", "Council calendar": "परिषद कैलेंडर", "Open full Inbox": "पूरा इनबॉक्स खोलें",
  "Overdue items": "अतिदेय कार्य", "Due in 7 days": "7 दिनों में देय", "Signatures & approvals": "हस्ताक्षर और अनुमोदन",
  "Desk summary": "डेस्क सारांश", "Next council sittings": "आगामी परिषद बैठकें", "Statutory calendar ahead (90 days)": "आगामी 90 दिनों का वैधानिक कैलेंडर",
  // 13.2: navigation, inbox buckets, home and attachment controls
  "All": "सभी", "Overdue": "अतिदेय", "This week": "इस सप्ताह", "Due this week": "इस सप्ताह देय",
  "Later & Ongoing": "बाद में और चालू", "Other terms": "अन्य सत्र", "Signatures & reviews": "हस्ताक्षर और समीक्षा",
  "Buckets": "श्रेणियाँ", "Most urgent first": "सबसे ज़रूरी पहले", "Team & tasks": "टीम और कार्य",
  "Back": "वापस", "Preview": "पूर्वावलोकन", "Proof PDF": "प्रमाण PDF", "Download PDF": "PDF डाउनलोड", "Preview PDF": "PDF पूर्वावलोकन",
  "Checks": "जाँच", "Entry and proof": "प्रविष्टि और प्रमाण", "Event": "घटना", "Latest 200, checked here": "नवीनतम 200, यहाँ जाँची गईं", "Credits across the listed courses": "सूचीबद्ध पाठ्यक्रमों के कुल क्रेडिट", "Workload by school": "स्कूलवार कार्यभार",
  "Executive tour": "कार्यकारी भ्रमण",
  // 14.0: stage 4 registers, connectors and sittings
  "Attendance": "उपस्थिति", "By category": "श्रेणी के अनुसार", "By grade": "ग्रेड के अनुसार", "Categories": "श्रेणियाँ", "Code": "कोड", "Coming first": "आगामी पहले", "Course": "पाठ्यक्रम", "Course grades": "पाठ्यक्रम ग्रेड", "Details and agenda": "विवरण और कार्यसूची", "Enrolment number": "नामांकन संख्या", "Extract": "उद्धरण", "Grades": "ग्रेड", "Highest grade point": "उच्चतम ग्रेड पॉइंट", "Lowest attendance": "न्यूनतम उपस्थिति", "Marks": "अंक", "Minutes": "कार्यवृत्त", "Most credits": "सर्वाधिक क्रेडिट", "Officers": "अधिकारी", "Pipeline": "प्रक्रिया क्रम", "Rollback": "वापसी", "Semesters": "सत्र", "Signatures": "हस्ताक्षर", "Where each body stands": "प्रत्येक निकाय की स्थिति", "Any grade": "कोई भी ग्रेड", "Any attendance": "कोई भी उपस्थिति", "Every stage": "हर चरण", "Every body": "हर निकाय", "Any officer": "कोई भी अधिकारी", "Any record": "कोई भी अभिलेख", "Any event": "कोई भी घटना", "Any dataset": "कोई भी डेटासेट", "Every programme": "हर कार्यक्रम", "Any category": "कोई भी श्रेणी", "Any semester": "कोई भी सत्र",
  "Whole team": "पूरी टीम", "Any state": "कोई भी स्थिति", "Any data": "कोई भी डेटा", "All areas": "सभी क्षेत्र", "Four questions for the leadership": "नेतृत्व के लिए चार प्रश्न", "Seniority": "वरिष्ठता", "Your team's tasks": "आपकी टीम के कार्य", "Datasets": "डेटासेट", "Order": "क्रम",
  // 14.0-d: workbenches, the data hub, the brief and the team
  "AI drafts": "AI मसौदे", "AI requests": "AI अनुरोध", "Access and DPDP": "पहुँच और DPDP", "Accreditation and ranking": "प्रत्यायन और रैंकिंग", "Anomalies": "विसंगतियाँ", "Anomaly rules": "विसंगति नियम", "Applications": "आवेदन", "Batch": "बैच", "By date": "तिथि के अनुसार", "By framework": "ढाँचे के अनुसार", "By school and criterion": "स्कूल और मानदंड के अनुसार", "Calculation": "गणना", "Can we trust the figures": "क्या आँकड़ों पर भरोसा किया जा सकता है", "Catalogue": "सूची", "Changes": "परिवर्तन", "Completeness": "पूर्णता", "Connector runs": "कनेक्टर रन", "Connectors": "कनेक्टर", "Contact": "संपर्क", "Courses and credits": "पाठ्यक्रम और क्रेडिट", "Criteria": "मानदंड", "Data custody": "डेटा अभिरक्षा", "Data hub": "डेटा केंद्र", "Dataset": "डेटासेट", "Degree and placement": "उपाधि और प्लेसमेंट", "Details": "विवरण", "Domains": "क्षेत्र", "Due first": "पहले देय", "Enrolment by year": "वर्षवार नामांकन", "Extended Profile": "विस्तारित प्रोफ़ाइल", "Figure": "आँकड़ा", "Fingerprint": "फ़िंगरप्रिंट", "Five years": "पाँच वर्ष", "Frameworks": "ढाँचे", "From source to return": "स्रोत से रिटर्न तक", "Governance and workload": "शासन और कार्यभार", "Graduate": "स्नातक", "Graduates by year": "वर्षवार स्नातक", "Grants, publications, patents and ventures, each entered with its proof, for the year in the ribbon.": "अनुदान, प्रकाशन, पेटेंट और उद्यम, प्रत्येक अपने प्रमाण के साथ, रिबन में दिए वर्ष के लिए।", "How the score is made": "अंक कैसे बनता है", "Inputs and origins": "इनपुट और स्रोत", "Kinds": "प्रकार", "Last paper, latest first": "अंतिम प्रश्नपत्र, नवीनतम पहले", "Latest change first": "नवीनतम परिवर्तन पहले", "Latest first": "नवीनतम पहले", "Lineage": "वंशावली", "Load by report": "रिपोर्ट के अनुसार भार", "Matrix": "मैट्रिक्स", "Narrative": "विवरणात्मक", "Open": "खोलें", "Parts": "भाग", "Parts and criteria": "भाग और मानदंड", "Personal data": "व्यक्तिगत डेटा", "Posts": "पद", "Programme, A to Z": "कार्यक्रम, A से Z", "Quality by school": "स्कूलवार गुणवत्ता", "Record": "अभिलेख", "Record and consent": "अभिलेख और सहमति", "Register": "रजिस्टर", "Result": "परिणाम", "Roles": "भूमिकाएँ", "Schools": "स्कूल", "Sessions": "सत्र", "Severities": "गंभीरता", "Show": "दिखाएँ", "Snapshots": "स्नैपशॉट", "Source states": "स्रोत स्थिति", "Stages": "चरण", "States": "स्थितियाँ", "Statuses": "स्थिति", "Summary": "सारांश", "Task": "कार्य", "Text": "पाठ", "Title, A to Z": "शीर्षक, A से Z", "Today": "आज", "Types": "प्रकार", "Units": "इकाइयाँ", "University and central offices": "विश्वविद्यालय और केंद्रीय कार्यालय", "Value for the year": "वर्ष का मान", "What happens": "क्या होता है", "What it found": "इसे क्या मिला", "What the console holds": "कंसोल में क्या है", "Where figures come from": "आँकड़े कहाँ से आते हैं", "Year by year": "वर्षवार",
  // 14.0: the context ribbon
  "Reset": "पुनः सेट करें", "Published figures": "प्रकाशित आंकड़े", "Live registers": "चालू रजिस्टर", "Not started": "शुरू नहीं हुआ",
  // 12.18: the rebuilt frame
  "Home": "होम", "Inbox": "इनबॉक्स", "Academic year": "शैक्षणिक वर्ष", "Semester": "सत्र", "School": "विद्यालय", "Year": "वर्ष", "Odd, July to December": "विषम, जुलाई से दिसंबर", "Even, January to June": "सम, जनवरी से जून", "Whole year": "पूरा वर्ष", "What you are looking at": "आप क्या देख रहे हैं", "Custodian of the university's data. May assign work to any post.": "विश्वविद्यालय के डेटा के संरक्षक। किसी भी पद को कार्य सौंप सकते हैं।", "Go to Home": "होम पर जाएँ", "My desk": "मेरी मेज़", "Tasks": "कार्य", "Faculty and research": "संकाय और अनुसंधान", "Administration": "प्रशासन", "The institution at a glance": "संस्थान एक नज़र में", "Programmes and courses": "कार्यक्रम और पाठ्यक्रम", "Examinations and results": "परीक्षाएँ और परिणाम", "Enrolment and records": "नामांकन और अभिलेख", "Placements and alumni": "प्लेसमेंट और पूर्व छात्र", "Incubation and events": "इनक्यूबेशन और कार्यक्रम", "NIRF and AISHE": "NIRF और AISHE", "NBA and NABH": "NBA और NABH", "Signed ledger": "हस्ताक्षरित बहीखाता", "Evidence vault": "साक्ष्य भंडार", "Accounts and access": "खाते और पहुँच", "Institution settings": "संस्थान सेटिंग्स", "Imports and backups": "आयात और बैकअप",
  // 12.17: the map
  "Academics and NEP": "शिक्षा और NEP", "Brief": "सारांश", "Command centre": "कमान केंद्र", "Credit structure": "क्रेडिट संरचना", "Data and reconciliation": "डेटा और मिलान", "Faculty roster": "संकाय सूची", "Governance": "शासन", "Leadership brief": "नेतृत्व सारांश", "My queue": "मेरी कतार", "NEP 2020": "NEP 2020", "NEP to NAAC links": "NEP से NAAC लिंक", "Queue": "कतार", "Records and ledger": "अभिलेख और बहीखाता", "Reports": "रिपोर्ट", "Resolutions and action taken": "संकल्प और की गई कार्रवाई", "SSR and DVV": "SSR और DVV", "Sittings": "बैठकें", "Statutory bodies": "वैधानिक निकाय", "Students and research": "विद्यार्थी और अनुसंधान", "groups": "समूह", "Help": "सहायता", "Your queue": "आपकी कतार", "Demonstration sandbox": "प्रदर्शन सैंडबॉक्स",
  // 12.15: accreditation areas, new screens
  "Annual AQAR": "वार्षिक AQAR", "DVV and NEP links": "DVV और NEP लिंक", "Dossier": "दस्तावेज़ संकलन", "IQAC data engine": "IQAC डेटा इंजन", "Metrics": "मापदंड", "NAAC cycle": "NAAC चक्र", "NABH (hospital)": "NABH (अस्पताल)", "Privacy and grievance": "निजता और शिकायत", "Rankings and boards": "रैंकिंग और बोर्ड", "Readiness": "तैयारी", "SSR values": "SSR मान", "Simulator": "सिम्युलेटर", "What-if simulator": "यदि-तो सिम्युलेटर", "Move a decision and see the computed NAAC and NIRF parts move. A projection, never a promise of a grade or rank.": "निर्णय बदलें और देखें कि गणना से मिलने वाले NAAC और NIRF भाग कैसे बदलते हैं। यह अनुमान है, ग्रेड या रैंक का वादा नहीं।", "NIRF and AISHE for the university; NBA for the Faculty of Technology's programmes; NABH for the dental teaching hospital only.": "विश्वविद्यालय के लिए NIRF और AISHE; प्रौद्योगिकी संकाय के कार्यक्रमों के लिए NBA; NABH केवल दंत शिक्षण अस्पताल के लिए।", "One set of figures for every return: readiness by framework, contradictions to settle, the crosswalk, and the evidence review queue.": "हर रिटर्न के लिए आँकड़ों का एक ही समूह: ढाँचे के अनुसार तैयारी, सुलझाने योग्य विरोधाभास, क्रॉसवॉक और साक्ष्य समीक्षा कतार।", "The NAAC Health Sciences manual (it applies because the university runs a dental teaching hospital), covering all six faculties: the annual AQAR, the metrics, the Cycle 1 SSR against DVV, NEP links and the dossier.": "NAAC स्वास्थ्य विज्ञान मैनुअल (विश्वविद्यालय दंत शिक्षण अस्पताल चलाता है, इसलिए लागू), सभी छह संकायों सहित: वार्षिक AQAR, मापदंड, चक्र 1 का SSR बनाम DVV, NEP लिंक और दस्तावेज़ संकलन।", "Demonstration": "प्रदर्शन", "sections": "अनुभाग", "Contradictions to settle before a validator finds them": "सत्यापनकर्ता के पकड़ने से पहले सुलझाने योग्य विरोधाभास", "One figure, every return": "एक बार दर्ज, हर जगह उपयोग", "Accreditation position by NAAC criterion": "NAAC मानदंड के अनुसार प्रत्यायन स्थिति", "Where the next marks come from": "अगले अंक कहाँ से आएँगे", "Who is carrying what": "कौन क्या संभाल रहा है", "Action taken on council resolutions": "परिषद के संकल्पों पर की गई कार्रवाई", "Early warnings": "प्रारंभिक चेतावनियाँ", "Scenario: what a decision would change": "परिदृश्य: निर्णय से क्या बदलेगा", "Gazetting: two signatures": "राजपत्र: दो हस्ताक्षर", "Reporting line": "रिपोर्टिंग रेखा", "Officer credentials": "अधिकारी पहचान", "Role demonstration": "भूमिका प्रदर्शन", "Sign in": "साइन इन करें", "Assign a task": "कार्य सौंपें", "Print the brief": "सारांश छापें", "Notifications": "सूचनाएँ",
  // 12.14: menu groups, new areas and sections
  "Executive brief": "कार्यकारी सारांश", "Team and tasks": "टीम और कार्य", "Accreditation (IQAC)": "प्रत्यायन (IQAC)", "All tasks": "सभी कार्य", "Assigned by me": "मेरे द्वारा सौंपे गए", "Faculties and staff": "संकाय और कर्मचारी", "Grievance and privacy": "शिकायत और निजता", "Ledger and security": "बहीखाता और सुरक्षा", "My tasks": "मेरे कार्य", "My team": "मेरी टीम", "Organisation": "संगठन", "Quality directives": "गुणवत्ता निर्देश", "Rankings and NBA": "रैंकिंग और NBA", "Resolutions and ATRs": "संकल्प और ATR", "Waiting for me": "मेरी प्रतीक्षा में", "Executive": "कार्यकारी", "Statutory governance": "वैधानिक शासन", "Academics and students": "शिक्षा और विद्यार्थी", "Research and accreditation": "अनुसंधान और प्रत्यायन", "Registers and operations": "रजिस्टर और संचालन", "NAAC metrics": "NAAC मापदंड", "Projection and what-if": "अनुमान और यदि-तो", "Ledger": "बहीखाता", "Security log": "सुरक्षा लॉग",
  "My work": "मेरा कार्य", "Councils": "परिषदें", "Academics": "शैक्षणिक", "Students": "विद्यार्थी", "Accreditation": "प्रत्यायन",
  "Research": "अनुसंधान", "Events and outreach": "कार्यक्रम और जनसंपर्क", "Compliance": "अनुपालन", "Records": "अभिलेख", "System": "सिस्टम",
  "Walkthrough": "मार्गदर्शित भ्रमण", "Your account": "आपका खाता", "Search": "खोजें", "Assign": "सौंपें", "Ask": "पूछें", "Menu": "मेनू",
  "Whole university": "संपूर्ण विश्वविद्यालय", "Skip to content": "मुख्य सामग्री पर जाएँ", "Loading…": "लोड हो रहा है…", "Language": "भाषा",
  "Checking ledger…": "खाता-बही जाँची जा रही है…", "Ledger verified": "खाता-बही सत्यापित", "Ledger mismatch": "खाता-बही में असंगति",
  "Ledger not checked": "खाता-बही जाँची नहीं गई", "Switch to the dark theme": "गहरी थीम पर जाएँ", "Switch to the light theme": "हल्की थीम पर जाएँ",
  "Demonstration mode: sample records, signed in by role, on this computer only.": "प्रदर्शन मोड: नमूना अभिलेख, भूमिका द्वारा प्रवेश, केवल इसी कंप्यूटर पर।",
  "This page could not be loaded": "यह पृष्ठ लोड नहीं हो सका", "Try again": "फिर से प्रयास करें", "Go to My work": "मेरे कार्य पर जाएँ",
  "Quality and accreditation": "गुणवत्ता और प्रत्यायन",
  "Overview": "अवलोकन", "Calendar": "कैलेंडर", "Bodies": "निकाय", "Resolutions": "संकल्प", "Action taken": "की गई कार्रवाई", "Committees": "समितियाँ",
  "Agenda proposals": "कार्यसूची प्रस्ताव", "Monthly report": "मासिक प्रतिवेदन", "Programmes": "कार्यक्रम", "Courses": "पाठ्यक्रम",
  "Credits (NEP 2020)": "क्रेडिट (NEP 2020)", "Credits and ABC": "क्रेडिट और ABC", "Outcomes": "परिणाम", "Timetable": "समय-सारणी",
  "Faculty": "शिक्षक", "Faculties": "संकाय", "NEP return": "NEP प्रतिवेदन", "Indian Knowledge Systems": "भारतीय ज्ञान परंपरा",
  "Admissions": "प्रवेश", "Student records": "विद्यार्थी अभिलेख", "Examinations": "परीक्षाएँ", "Results and degrees": "परिणाम और उपाधियाँ",
  "Placements": "नियोजन", "Alumni": "पूर्व विद्यार्थी", "Retention": "प्रतिधारण", "Consent": "सहमति", "Crosswalk": "ढाँचों का मिलान",
  "NEP and NAAC links": "NEP और NAAC संबंध", "Projection": "अनुमान", "Directives": "निर्देश", "NAAC dossier": "NAAC संचिका",
  "Grants": "अनुदान", "Publications": "प्रकाशन", "Patents": "पेटेंट", "Incubation": "इनक्यूबेशन", "Events": "कार्यक्रम",
  "Campaigns": "अभियान", "Enquiries": "पूछताछ", "Statutory calendar": "वैधानिक कैलेंडर", "Data protection": "डेटा संरक्षण",
  "Grievances": "शिकायतें", "Statutes and policies": "परिनियम और नीतियाँ", "Disclosures": "प्रकटीकरण", "Dispatch": "प्रेषण",
  "Evidence": "साक्ष्य", "Ledger": "खाता-बही", "Accounts": "खाते", "Set-up": "व्यवस्था", "Devices": "उपकरण", "Backups": "बैकअप",
  "Reminders": "अनुस्मारक", "Security log": "सुरक्षा लॉग", "Data health": "डेटा की स्थिति", "Import": "आयात", "Measures": "मापदंड",
  "Year plan": "वार्षिक योजना",
  "Sittings from notice to gazetted minutes, and the action taken on every resolution.": "सूचना से राजपत्रित कार्यवृत्त तक की बैठकें, और प्रत्येक संकल्प पर की गई कार्रवाई।",
  "Programmes, courses and their credit structures under NEP 2020, outcomes, the timetable, faculty, the state NEP return and the six faculties.":
    "NEP 2020 के अंतर्गत कार्यक्रम, पाठ्यक्रम और उनकी क्रेडिट संरचना, परिणाम, समय-सारणी, शिक्षक, राज्य का NEP प्रतिवेदन और छह संकाय।",
  "Admissions against seats, individual student records under the DPDP Act, examinations, results, credits to the Academic Bank of Credits, and placements.":
    "सीटों के सापेक्ष प्रवेश, DPDP अधिनियम के अंतर्गत विद्यार्थियों के व्यक्तिगत अभिलेख, परीक्षाएँ, परिणाम, एकेडमिक बैंक ऑफ क्रेडिट्स में क्रेडिट, और नियोजन।",
  "NAAC (Health Sciences manual), NIRF, NBA and NABH: work assigned and approved by a second officer, and returns built from one set of figures.":
    "NAAC (स्वास्थ्य विज्ञान नियमावली), NIRF, NBA और NABH: सौंपा गया और दूसरे अधिकारी द्वारा अनुमोदित कार्य, और एक ही आँकड़ों से बने प्रतिवेदन।",
  "Grants, publications, patents and ventures, each entered with its proof.": "अनुदान, प्रकाशन, पेटेंट और उद्यम, प्रत्येक अपने प्रमाण के साथ दर्ज।",
  "Institutional events, outreach campaigns and admission enquiries.": "संस्थागत कार्यक्रम, जनसंपर्क अभियान और प्रवेश पूछताछ।",
  "Every recurring statutory duty with its owner and due date, data protection under the DPDP Act, grievances, and policies.":
    "प्रत्येक आवर्ती वैधानिक दायित्व उसके उत्तरदायी और नियत तिथि सहित, DPDP अधिनियम के अंतर्गत डेटा संरक्षण, शिकायतें और नीतियाँ।",
  "Correspondence, the evidence vault, and the signed ledger of every institutional change.": "पत्राचार, साक्ष्य भंडार, और प्रत्येक संस्थागत परिवर्तन की हस्ताक्षरित खाता-बही।",
  "Set-up, accounts, the devices signed in, nightly backups with restore tests, and reminders.": "व्यवस्था, खाते, प्रवेशित उपकरण, पुनर्स्थापन परीक्षण सहित रात्रिकालीन बैकअप, और अनुस्मारक।",
};

const DICT = { gu: GU, hi: HI };

function stored() {
  try { const v = localStorage.getItem(KEY); return LANGS.some((l) => l.code === v) ? v : "en"; } catch { return "en"; }
}

let lang = stored();
document.documentElement.lang = lang === "en" ? "en-IN" : lang;

export const currentLang = () => lang;
export function t(s) { return lang === "en" || typeof s !== "string" ? s : (DICT[lang][s] ?? s); }

// How many frame strings each language covers, for the Account page.
export function coverage(code) { return code === "en" ? null : Object.keys(DICT[code] || {}).length; }

export function setLang(code) {
  if (!LANGS.some((l) => l.code === code) || code === lang) return;
  lang = code;
  try { localStorage.setItem(KEY, code); } catch { /* the choice lasts for this visit */ }
  document.documentElement.lang = code === "en" ? "en-IN" : code;
  window.dispatchEvent(new CustomEvent("bu:lang", { detail: code }));
}
