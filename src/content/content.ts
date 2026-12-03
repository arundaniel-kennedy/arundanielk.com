/**
 * Everything about me that appears in the city, in one place. Taken from
 * arundanielk.dev and my resume; edit it here and the billboards, ads, signs
 * and info panels all follow.
 *
 * Contact rules: the city uses me@arundanielk.dev and never shows a phone number.
 */

export interface Link {
  label: string;
  url: string;
}

/** What opens when you walk up to something and press E. */
export interface InfoCard {
  /** Small line above the title: what kind of thing it is, when. */
  kicker: string;
  title: string;
  /** One or two sentences. */
  lead: string;
  points?: string[];
  /** Label and value pairs (stack, client, team...). */
  facts?: [string, string][];
  links?: Link[];
}

/**
 * How it looks in the city. Sign text is drawn in the 5x7 pixel font
 * (capitals, digits and a little punctuation), so keep lines short.
 */
export interface SignDesign {
  /** Big top line. */
  headline: string;
  /**
   * Smaller lines under it (billboards fit about 16 characters a line, ads about 9).
   * On a billboard, one or two short lines (7 characters or fewer) are drawn big.
   */
  lines: string[];
  background: string;
  text: string;
  accent: string;
}

export interface ContentItem {
  card: InfoCard;
  sign: SignDesign;
}

export const PROFILE = {
  name: "Arun Daniel Kennedy",
  role: "Full Stack Developer",
  email: "me@arundanielk.dev",
  website: "https://arundanielk.dev",
  github: "https://github.com/arundaniel-kennedy",
  linkedin: "https://linkedin.com/in/arundanielk",
  resume: "https://arundanielk.dev/docs/arundanielk-resume.pdf",
  cv: "https://arundanielk.dev/docs/arundanielk-cv.pdf",
};

const email: Link = { label: "Email me", url: `mailto:${PROFILE.email}` };
const resume: Link = { label: "Resume (PDF)", url: PROFILE.resume };

const SKILLS: [string, string][] = [
  ["Languages", "JavaScript, TypeScript, Python, PHP, Java, C/C++, SQL"],
  ["Front end", "React, Next.js, Redux, HTML/CSS, Tailwind CSS, Bootstrap, jQuery"],
  ["Back end", "Node.js/Express, Django, Flask, CodeIgniter, Laravel, REST APIs, JWT/OAuth"],
  ["Data & DevOps", "PostgreSQL, MySQL, MongoDB, SQLite, Redis, Docker, AWS, GCP, GitHub Actions, Nginx, CI/CD"],
];

const skillsCard: InfoCard = {
  kicker: "Skills",
  title: "My skills",
  lead: "Full-stack developer with 4.5 years of industry experience shipping web products end to end: React and Next.js front ends, Python and Node.js APIs, SQL and NoSQL data, and CI/CD.",
  facts: SKILLS,
  links: [resume, { label: "GitHub", url: PROFILE.github }],
};

/** A "My skills" billboard showing a few of them. */
function skillsBoard(skills: string[], background: string, text: string, accent: string): SignDesign {
  return { headline: "MY SKILLS", lines: skills, background, text, accent };
}

export const CONTENT = {
  // ---- billboards: projects (Back Bay towers) and skills
  kingsgarden: {
    card: {
      kicker: "Project · 2026 · Live",
      title: "King's Garden Church",
      lead: "A church website with an events admin, for King's Garden Church in Nashua, NH.",
      points: [
        "Custom registration forms, signed waivers, spot limits and child pick-up codes",
        "Admin behind passkey-only sign-in",
        "A photo pipeline that covers every face before publishing, unless consent is recorded",
      ],
      facts: [["Stack", "Next.js 16, React 19, SQLite, Vitest, Playwright"]],
      links: [{ label: "Live site", url: "https://kingsgarden.church" }],
    },
    sign: {
      headline: "KING'S GARDEN",
      lines: ["CHURCH WEBSITE", "+ EVENTS ADMIN", "NEXT.JS  2026"],
      background: "#245d94",
      text: "#fbfbf7",
      accent: "#f4d26b",
    },
  },
  kambaz: {
    card: {
      kicker: "Project · 2025 · Team of 3",
      title: "Kambaz + Pazza",
      lead: "A Canvas-style learning management system with Pazza, a Piazza-style Q&A.",
      points: [
        "Courses, modules, assignments and enrollments",
        "Q&A with folders, student and instructor answers, and threaded follow-ups",
      ],
      facts: [["Stack", "Next.js, TypeScript, Redux, Node.js/Express, MongoDB"]],
      links: [{ label: "GitHub", url: "https://github.com/arundaniel-kennedy/webdev-project-pazza" }],
    },
    sign: {
      headline: "KAMBAZ+PAZZA",
      lines: ["LMS + Q&A", "TEAM OF 3", "NEXT.JS  2025"],
      background: "#b23c43",
      text: "#fbfbf7",
      accent: "#f4d26b",
    },
  },
  photodrop: {
    card: {
      kicker: "Project · 2026",
      title: "Photo Drop",
      lead: "An upload portal where friends submit photos and an admin approves them into Google Photos.",
      points: ["Server-side token refresh", "Auth-gated previews and upload validation"],
      facts: [["Stack", "Next.js 14, SQLite, Google OAuth"]],
      links: [{ label: "GitHub", url: "https://github.com/arundaniel-kennedy/google-photos-upload-app" }],
    },
    sign: {
      headline: "PHOTO DROP",
      lines: ["UPLOAD PORTAL", "FOR GOOGLE PHOTOS", "NEXT.JS  2026"],
      background: "#2f6240",
      text: "#fbfbf7",
      accent: "#f4d26b",
    },
  },
  risenln: {
    card: {
      kicker: "Project · 2023–2025 · Live",
      title: "RisenLN",
      lead: "A website for reading a novel series.",
      points: ["Volumes, a story timeline and an art gallery"],
      facts: [["Stack", "Gatsby (React), SCSS"]],
      links: [{ label: "Live site", url: "https://risenln.com" }],
    },
    sign: {
      headline: "RISENLN",
      lines: ["NOVEL READER", "TIMELINE+GALLERY", "GATSBY 2023-25"],
      background: "#16172a",
      text: "#fbfbf7",
      accent: "#f39a6b",
    },
  },
  // "My skills" boards round town, two or three skills each; every one opens the same card
  skills: { card: skillsCard, sign: skillsBoard(["REACT", "NEXT.JS"], "#fbfbf7", "#16172a", "#b23c43") },
  skillsPython: { card: skillsCard, sign: skillsBoard(["PYTHON", "DJANGO"], "#245d94", "#fbfbf7", "#f4d26b") },
  skillsNode: { card: skillsCard, sign: skillsBoard(["NODE.JS", "MONGODB"], "#2f6240", "#fbfbf7", "#f4d26b") },
  skillsCloud: { card: skillsCard, sign: skillsBoard(["DOCKER", "AWS"], "#16172a", "#fbfbf7", "#79c0ea") },
  skillsData: { card: skillsCard, sign: skillsBoard(["SQL", "REDIS"], "#b23c43", "#fbfbf7", "#f4d26b") },
  skillsTypes: { card: skillsCard, sign: skillsBoard(["TYPESCRIPT", "JAVASCRIPT", "TAILWIND CSS"], "#fbfbf7", "#16172a", "#245d94") },

  // ---- bus-stop ads
  hiring: {
    card: {
      kicker: "For hire",
      title: "Full-time from Summer 2027",
      lead: "I'm finishing my master's in Computer and Informational Science at Northeastern (4.0 GPA) and looking for full-time full-stack roles from Summer 2027.",
      links: [email, resume, { label: "arundanielk.dev", url: PROFILE.website }],
    },
    sign: { headline: "FOR HIRE", lines: ["FROM 2027"], background: "#b23c43", text: "#fbfbf7", accent: "#f4d26b" },
  },
  github: {
    card: {
      kicker: "Code",
      title: "GitHub",
      lead: "Code for my projects and coursework.",
      links: [{ label: "github.com/arundaniel-kennedy", url: PROFILE.github }],
    },
    sign: { headline: "GITHUB", lines: ["MY CODE"], background: "#16172a", text: "#fbfbf7", accent: "#79c0ea" },
  },
  linkedin: {
    card: {
      kicker: "Say hello",
      title: "LinkedIn",
      lead: "My work history, and the place to connect.",
      links: [{ label: "linkedin.com/in/arundanielk", url: PROFILE.linkedin }, email],
    },
    sign: { headline: "LINKEDIN", lines: ["SAY HELLO"], background: "#245d94", text: "#fbfbf7", accent: "#f4d26b" },
  },
  stack: {
    card: skillsCard,
    sign: { headline: "MY SKILLS", lines: ["REACT+SQL"], background: "#fbfbf7", text: "#16172a", accent: "#2f6240" },
  },

  // ---- building signs: past work, school
  skopsys: {
    card: {
      kicker: "Consultant · Jan–Jun 2019 · Chennai",
      title: "Skopsys",
      lead: "Delivered a $30K inventory management system for a computer rental business.",
      points: ["Everything from inventory tracking to invoice generation"],
      facts: [["Stack", "PHP, JavaScript, AJAX"]],
    },
    sign: { headline: "SKOPSYS", lines: [], background: "#16172a", text: "#f4d26b", accent: "#f4d26b" },
  },
  svce: {
    card: {
      kicker: "Front-end developer · 2018–2019",
      title: "SVCE websites",
      lead: "Designed and built the NAAC, IQAC and QMC websites for my college's quality and accreditation bodies, at Sri Venkateswara College of Engineering in Chennai.",
      links: [
        { label: "NAAC", url: "https://www.svce.ac.in/NAAC/" },
        { label: "IQAC", url: "https://www.svce.ac.in/IQAC/" },
        { label: "QMC", url: "https://www.svce.ac.in/QMC/" },
      ],
    },
    sign: { headline: "SVCE", lines: [], background: "#245d94", text: "#fbfbf7", accent: "#fbfbf7" },
  },
  eternosoft: {
    card: {
      kicker: "Senior Web Developer · 2020–2022 · Chennai",
      title: "Eternosoft",
      lead: "I was the first employee at this product company, so I did it all: product design, development, testing and deployment.",
      points: [
        "React interfaces on Django APIs: Redis caching and request batching cut page loads by 40% and database load by 30%",
        "Code-splitting took Lighthouse scores from the mid-60s to 90+",
        "Led a two-person front-end team through mentoring and code review",
        "Ran DevOps with Docker Compose, AWS, Nginx and GitHub Actions blue-green deploys: releases went from hours to under 10 minutes",
      ],
    },
    sign: { headline: "ETERNOSOFT", lines: [], background: "#262941", text: "#79c0ea", accent: "#79c0ea" },
  },
  avrl: {
    card: {
      kicker: "Forward Deployment Engineer · 2022–2024 · Remote",
      title: "AVRL",
      lead: "Industry 4.0 automation for top third-party logistics companies.",
      points: [
        "Python API endpoints for real-time EDI tender rating, with sub-second responses at thousands of requests a minute",
        "Turned complex, non-standard customer requirements into tested, reusable JavaScript automations that kept customer data confidential",
        "Worked daily with global teams",
      ],
    },
    sign: { headline: "AVRL", lines: [], background: "#fbfbf7", text: "#245d94", accent: "#245d94" },
  },
  northeastern: {
    card: {
      kicker: "Master's · 2025–2027",
      title: "Northeastern University",
      lead: "M.S. in Computer and Informational Science at Khoury College of Computer Sciences, Boston. 4.0 GPA so far.",
      points: ["Before this: B.E. in Computer Science and Engineering at SVCE, Chennai (2016–2020), GPA 8.47/10"],
      links: [resume],
    },
    sign: { headline: "NORTHEASTERN", lines: [], background: "#b23c43", text: "#fbfbf7", accent: "#fbfbf7" },
  },
} satisfies Record<string, ContentItem>;

export type ContentId = keyof typeof CONTENT;
