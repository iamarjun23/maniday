// Site content as the pages show it today. The admin panel (admin/) edits a copy saved in this browser,
// and js/cms.js applies that copy to the pages. A section never edited in the admin keeps its hand-built HTML.
// ponytail: localStorage = one browser on one address (keep the same port). Fine for a demo laptop;
// move to a shared JSON file or a small backend before real launch.
(() => {
  const KEY = 'manidhay-admin', V = 2; // bump V when the seed changes so stale copies are replaced
  const WP = 'https://www.manidhay.com/wp-content/uploads/';
  const uid = () => Math.random().toString(36).slice(2, 9);
  const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

  const SEED = () => ({
    v: V,
    enquiries: [
      { name: 'Ravi Kumar H', phone: '+91 98450 21734', email: 'ravi.h@example.com', service: 'Complete project', message: '30x40 plot in Hiremagalur, want a 2-floor home. Budget around 45 lakhs.', date: day(0), status: 'New' },
      { name: 'Deepa Shetty', phone: '+91 99001 48210', email: '', service: 'Readymade compound wall', message: 'Coffee estate boundary, approx 600 running ft, near Aldur.', date: day(0), status: 'New' },
      { name: 'Arun Gowda', phone: '+91 97411 30958', email: 'arun.g@example.com', service: 'Government approvals', message: 'Need plan sanction for a commercial building in Chikmagalur town.', date: day(1), status: 'New' },
      { name: 'Meghana R', phone: '+91 96320 77145', email: 'meghana.r@example.com', service: 'Academy course', message: 'Final year BE student, interested in structural design course.', date: day(2), status: 'Called' },
      { name: 'Suresh Bhat', phone: '+91 94481 26603', email: '', service: 'Loans and finance', message: 'Construction loan for a house in Kadur, need estimate for bank.', date: day(4), status: 'Quoted' },
      { name: 'Lakshmi Narayan', phone: '+91 98862 51409', email: 'lnarayan@example.com', service: 'Architecture', message: 'Elevation and interiors for a 3BHK in Bangalore.', date: day(6), status: 'Won' },
      { name: 'Prakash M', phone: '+91 90083 64271', email: '', service: 'Construction', message: 'Godown construction in Tarikere, 4000 sq ft.', date: day(9), status: 'Quoted' },
      { name: 'Kavya Prasad', phone: '+91 99723 18850', email: 'kavya.p@example.com', service: 'Engineering design', message: 'Structural drawings for G+2 residence.', date: day(14), status: 'Closed' }
    ],
    // same order as the projects page; the home page shows the first six
    projects: [
      ['Mahalakshmi Temple', 'Chikmagalur', 2018, 'Building', 'Completed', '2018/06/mahalakshmi-temple-chikmagalur-4.jpg', 'Temple construction'],
      ['Vistara County Resort', 'Chikmagalur', 2018, 'Building', 'Completed', '2018/06/vistara-county-resort-chikmagalur-3.jpg', 'Resort cottages'],
      ['VCNR Group', 'Nelamangala, Bangalore', 2020, 'Compound wall', 'Completed', '2020/07/ready-made-aerated-concrete-wall-vcnr-group-nelmangala-bangalore-1.jpeg', 'Readymade concrete compound wall'],
      ['MRF Showroom', 'I G Road, Chikmagalur', 2026, 'Building', 'Under construction', '2020/07/mrf-showroom-i-g-road-chikmagalur-3-scaled-1024x573.jpg', 'Commercial showroom on the main road'],
      ['Aura Homestay', 'Chikmagalur', 2018, 'Building', 'Completed', '2018/06/aura-homestay-chikmagalur-2.jpg', '3,500 sq ft, 5 guest rooms'],
      ["St Mary's School", 'Chikmagalur', 2020, 'Compound wall', 'Completed', '2020/07/st-marys-school-project-chikmagalur-1.jpeg', 'School boundary wall'],
      ['Godown & labour shed', 'Madapura, Somwarpet', 2020, 'Compound wall', 'Completed', '2020/07/ready-made-aerated-concrete-wall-godown-and-labour-shed-for-mr-p-k-ganapathy-madapura-somwarpet-1.jpg', 'Wall, godown and shed'],
      ['Residence', 'Mudigere', 2026, 'Building', 'Under construction', '2020/07/residence-at-mudigere-1-1024x720.jpeg', 'Family home in the hills'],
      ['Hosur project', 'Hosur', 2018, 'Compound wall', 'Completed', '2018/06/ready-made-aerated-concrete-wall-hosur-project-12.jpeg', 'Readymade concrete wall'],
      ['Sai Angels School', 'Chikmagalur', 2020, 'Compound wall', 'Completed', '2020/07/ready-made-aerated-concrete-wall-sai-angels-school-project-chikmagalur-1.jpeg', 'School boundary wall'],
      ['Commercial building', 'T C Palya, Bangalore', 2026, 'Building', 'Under construction', '2020/07/commercial-building-at-t-c-palya-bangalore-12-1024x677.jpeg', 'Multi-storey commercial block']
    ].map(([name, place, year, type, status, img, note]) => ({ name, place, year, type, status, img: WP + img, note })),
    services: [
      ['Engineering design', 'Homes, commercial buildings, institutions', 'Structural design, analysis and working drawings, done to code and checked before anything is built.', 'RCC structural design\nSteel structural design\nMEP: mechanical, electrical and plumbing layouts\nFire fighting design\nHeating, ventilation and air conditioning (HVAC)\nRCC detailing\nSteel detailing\nGeotechnical investigation and soil testing'],
      ['Architecture', 'Families building a home', 'Space planning, elevations, 3D views and interiors, designed around how your family lives and what your plot and the bylaws allow.', 'Building planning\nInterior design\n3D visualisation\nLandscape design\nResidential layout planning'],
      ['Government approvals', 'Anyone who needs a sanction', 'We know the offices and the paperwork. We prepare the drawings and documents, file them, and follow up until the approval is in your hands.', 'Blueprint online approval\nPWD SR estimation\nLocal body plan approvals'],
      ['Loans & finance', 'Home builders and buyers', 'Help with construction and mortgage loans, and the estimates and valuation reports banks ask for, so funds are released in step with the work.', 'Bank loan approvals for construction and mortgage\nBuilding estimation and valuation reports'],
      ['Construction', 'Homes, shops, schools, factories', 'Residential, commercial, institutional and industrial buildings, supervised with quality checks at every stage from the foundation to the housewarming.', 'RCC and steel building construction\nLayout development: roads, drains, water supply, power\nLow-cost housing inputs\nRenovation, retrofitting and rehabilitation\nBuilding estimation and BOQ preparation\nProject quality and site coordination\nProject management consultancy (PMC)'],
      ['Readymade compound walls', 'Where we started · 2018', 'Posts go in first, then factory-made aerated concrete panels slide into the slots. Your plot is secured quickly, with a neat finish and very little work on site.', 'Made off-site, cast under controlled conditions\nQuick to install, little work on site\nNo plastering or curing\nFor homes, schools, farms, godowns and factories'],
      ['Education & training', 'Students, engineers, homeowners', 'Practical teaching from the engineers who run our sites.', 'Civil engineering software\nEstimation, BOQ and valuation to bank standards\nSite engineer training, basic and advanced\nCivil engineering subjects for Diploma, BE and M.Tech\nMaterial testing, including soil']
    ].map(([title, audience, desc, points]) => ({ title, audience, desc, points })),
    // photo paths are relative to the site root
    team: [
      ['Prajna Ganapathy P', 'Administrator', 'prajna', 'Keeps the office, the paperwork and the schedule running, so nothing falls between the cracks.'],
      ['Sri Rama Rao T A', 'Technical head', 'sri-rama-rao', 'Leads the engineering on every project and signs off on how it is designed and built.'],
      ['Sridevi S Bhat', 'Architect & interior designer', 'sridevi', 'Turns your plot and your wishes into plans, elevations and interiors.'],
      ['Raghavendra J', 'Financial & real estate advisor', 'raghavendra', 'Helps with bank loans, estimates, valuation and property questions.'],
      ['Usha H J', 'Manager, electrical', 'usha', 'Plans and manages the electrical work, from layout to final connection.'],
      ['Shruthi L C', 'Manager, plumbing', 'shruthi', 'Plans and manages water supply and drainage across the building.'],
      ['Madhan N R', 'Site engineer', 'madhan', 'Runs the work on site and checks quality at every stage.'],
      ['Sagar Naik B S', 'Site engineer', 'sagar', 'Runs the work on site and keeps the job on schedule.']
    ].map(([name, role, f, bio]) => ({ name, role, img: 'img/team/' + f + '.jpg', bio })),
    courses: [
      ['Residential planning: plot to plan', 'Beginners', 6, 7999, 'Sridevi S Bhat', '2018/06/aura-homestay-chikmagalur-2.jpg', 'Setbacks, bylaws and a home plan that works on site'],
      ['Structural design for practising engineers', 'Engineers', 8, 12999, 'Sri Rama Rao T A', '2020/07/commercial-building-at-t-c-palya-bangalore-12-1024x677.jpeg', 'Beams, columns, slabs and footings, detailed and checked'],
      ['Estimation, costing & BOQ', 'All levels', 4, 5999, 'Raghavendra J', '2020/07/mrf-showroom-i-g-road-chikmagalur-3-scaled-1024x573.jpg', 'Quantity take-offs, rate analysis and bank-standard valuation'],
      ['Site execution & quality control', 'Engineers', 6, 9999, 'Madhan N R', '2018/06/vistara-county-resort-chikmagalur-3.jpg', 'Sequencing, checklists, material tests and daily reports'],
      ['Approvals & building licensing', 'All levels', 3, 4999, 'Prajna Ganapathy P', '2018/06/mahalakshmi-temple-chikmagalur-4.jpg', 'Documents, drawings, fees and follow-ups at each step'],
      ['Build your own home, wisely', 'Homeowners', 2, 2999, 'Sagar Naik B S', '2020/07/residence-at-mudigere-1-1024x720.jpeg', 'Budgets, loans, contracts and what to check before you pay']
    ].map(([title, level, weeks, price, teacher, img, summary]) => ({ title, level, weeks, price, teacher, img: WP + img, summary, status: 'Open' })),
    settings: {
      phone: '+91 99864 70846', whatsapp: '', email: 'info@manidhay.com',
      office: 'Raghavendra Swamy Math Building, Basavanahalli, Chikmagalur 577101', branch: 'Bangalore',
      facebook: 'https://www.facebook.com/ManidhayBusinessServices', instagram: 'https://www.instagram.com/manidhay',
      heroLeft: 'Your plot.', heroRight: 'Your keys.', tagline: 'Everything in between, handled by one team.',
      seoTitle: 'Manidhay Business Services | Civil Engineering, Construction & Academy, Karnataka',
      seoDesc: 'Design, government approvals, loans, construction and readymade compound walls from one team in Chikmagalur and Bangalore.'
    }
  });

  function load() {
    let db;
    try { db = JSON.parse(localStorage.getItem(KEY)); } catch {}
    if (!db || db.v !== V) db = SEED();
    ['enquiries', 'projects', 'services', 'team', 'courses'].forEach(k => db[k].forEach(x => x.id ||= uid()));
    return db;
  }
  function save(db) {
    try { localStorage.setItem(KEY, JSON.stringify(db)); return true; } catch { return false; }
  }

  window.SITE = { KEY, SEED, load, save, uid, day };
})();
