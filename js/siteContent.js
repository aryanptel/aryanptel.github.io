// © 2026 Aryan Patel. All rights reserved. No copying, reuse or adaptation without written permission. See LICENSE.
// Site content you can edit without touching the code.
// Leave a value as '' to hide it (empty links are not shown; empty photos show a placeholder frame).

const siteContent = {
  email: 'arynptel@gmail.com',

  // Visitor counter (GoatCounter, no cookies). Sign up at https://www.goatcounter.com, then put your site code here,
  // e.g. 'aryanptel' for https://aryanptel.goatcounter.com. Leave '' to switch counting off.
  analytics: { goatcounterCode: 'arynptel' },

  links: {
    github: 'https://github.com/aryanptel',
    linkedin: 'https://www.linkedin.com/in/aryan-patel-96b128222/',
    orcid: 'https://orcid.org/0009-0009-7005-9589',
    cvPdf: '',               // e.g. 'files/aryanPatelCv.pdf' (public version: no phone number, no referees)
    papers: 'https://scholar.google.com/citations?user=bQRvSv0AAAAJ&hl=en'   // all papers (Google Scholar)
  },

  // Notes (blog posts), newest first. Shown at the Notes airport and in the simple version.
  // href is relative to the site root, e.g. 'howItFlies/'.
  posts: [
    {
      id: 'how-it-flies',
      title: 'How this map flies',
      date: 'December 2026',
      summary: 'The physics behind this website: coordinated turns, the loiter law, the drone swarm, and how the land is drawn.',
      href: 'howItFlies/'
    }
  ],

  // Publications, newest first. Shown at the end of the Research section.
  // My own name, written exactly as in `me`, is shown in bold. Leave link '' to show the entry without a link.
  me: 'A. Patel',
  publications: [
    {
      authors: 'P. B. Gogoi, A. Prasad, A. Patel, R. Ramaswamy, D. Ghosal',
      title: 'Dynamics of Coupled D-dimensional Stuart–Landau Oscillators',
      venue: 'Physical Review E 112, 054221',
      year: '2025',
      link: 'https://doi.org/10.1103/kg1l-8dvc',
      linkLabel: 'DOI'
    },
    {
      authors: 'V. Juneja, S. Kumarasamy, A. Patel, A. Punnavajhala, R. Ramaswamy',
      title: 'Control Strategy for Generalized Synchrony in Coupled Dynamical Systems',
      venue: 'European Physical Journal Special Topics',
      year: '2025',
      link: 'https://doi.org/10.1140/epjs/s11734-025-02097-7',
      linkLabel: 'DOI'
    },
    {
      authors: 'A. Patel',
      title: 'The Design and Control of Autonomous Swarms',
      venue: "Master's Thesis",
      year: '2024',
      link: 'https://drive.google.com/file/d/1XgeaN2TDI2YtmM8sz-JviGFwUe5ga6DS/view?usp=drive_link',
      linkLabel: 'PDF'
    }
  ],

  // Research keywords lettered on the ground west of the Research airport, largest first.
  // Taken from my CV. Edit freely; words that do not fit in the clearing are left out.
  researchKeywords: {
    large: ['synchronization', 'nonlinear dynamics', 'coupled oscillators', 'swarms', 'GNC'],
    medium: ['Kuramoto', 'Stuart–Landau', 'generalized synchrony', 'Lyapunov exponents', 'bifurcations', 'complex networks',
             'chaos', 'Koopman operator', 'computer vision', 'flight dynamics', 'multi-agent systems', 'leader–follower',
             'fixed-wing aircraft', 'flight control', 'guidance & navigation', 'path planning', 'UAV autonomy', 'state estimation'],
    small: ['explosive synchronization', 'Clifford algebra', 'swarmalators', 'Lorenz attractor', 'invariant manifolds', 'time delay',
            'discrete maps', 'flocking', 'quadcopters', 'neural networks', 'symmetry', 'stability',
            'data-driven models', 'Erdős–Rényi', 'scale-free networks',
            'flight envelope', 'autopilot', 'sensor fusion', 'obstacle avoidance', 'visual navigation', 'collision-free flight',
            'exploration', '3D mapping', 'signed distance fields', 'waypoints']
  },

  // Wildlife photographs. Put image files in photos/ and fill in the fields.
  // The flight world shows the first 6; the simple version shows all 8.
  // Use compressed .webp or .jpg files, about 1600 px on the long side, with location (GPS) data removed.
  photos: [
    { src: '', species: '', place: '', alt: '' },
    { src: '', species: '', place: '', alt: '' },
    { src: '', species: '', place: '', alt: '' },
    { src: '', species: '', place: '', alt: '' },
    { src: '', species: '', place: '', alt: '' },
    { src: '', species: '', place: '', alt: '' },
    { src: '', species: '', place: '', alt: '' },
    { src: '', species: '', place: '', alt: '' }
  ],

  // The photograph found at the hidden spot in the south-west corner of the map.
  hiddenPhoto: { src: '', caption: '' },

  // A few lines about you outside work (Hobbies section).
  hobbies: ['football', 'badminton', 'chess', 'foosball', 'trekking', 'bike rides', 'cooking', 'clap box'],
  hobbiesNote: "Football and badminton when there's a game on; chess and foosball when there isn't. Free weekends go to trekking trails, usually with a camera along. At home I cook, mostly with eggs, and I'm learning to play the clap box."
};
