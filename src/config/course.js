/** Course and author information shown in the footer, the landing page, Help and exports. */
export const COURSE = {
  course: 'Testability',
  phase: 'Project Phase 1',
  instructor: 'Dr. Shahin Hessabi',
  semester: 'Semester 1, 1405–1406',
  author: { name: 'Amin Kafi', number: '405207469' },
};

/** "Amin Kafi (405207469)" */
export const authorLine = () => `${COURSE.author.name} (${COURSE.author.number})`;

export const LINKS = {
  repo: 'https://github.com/MohammadaminKafi/gate-wave',
  liveSite: 'https://mohammadaminkafi.github.io/gate-wave/',
  courseRepo: 'https://github.com/nassibehgolizadeh/Test_Project_2025',
};

export const APP = {
  name: 'GateWave',
  version: typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0',
  commit: typeof __GIT_SHA__ === 'string' ? __GIT_SHA__ : 'dev',
};
