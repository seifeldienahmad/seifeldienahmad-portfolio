import { createFileRoute } from "@tanstack/react-router";
import {
  motion,
  useScroll,
  useSpring,
  useInView,
  useMotionValue,
  useTransform,
  useReducedMotion,
  animate,
} from "motion/react";
import { useEffect, useRef, useState } from "react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "0xdaphantom | Official Portfolio" },
      {
        name: "description",
        content:
          "The official personal website of Seif Eldien Ahmad Mohammad, featuring cybersecurity projects, hands-on labs, and technical writing.",
      },
      {
        property: "og:url",
        content: "https://seifeldienahmad-portfolio.vercel.app/",
      },
    ],
    links: [
      {
        rel: "canonical",
        href: "https://seifeldienahmad-portfolio.vercel.app/",
      },
    ],
  }),
  component: Portfolio,
});

const NAV = [
  { id: "hero", label: "00 // HOME" },
  { id: "about", label: "01 // ABOUT" },
  { id: "experience", label: "02 // EXPERIENCE" },
  { id: "contact", label: "03 // CONTACT" },
];

const TECH_SKILLS = [
  { name: "Penetration Testing", evidence: "Projects & labs", href: "/experience/pentest#projects" },
  { name: "Networking", evidence: "Cisco training", href: "/experience/pentest#training-title" },
  { name: "Linux Administration", evidence: "Linux tools & projects", href: "/experience/development#projects-title" },
  { name: "Bash Scripting", evidence: "MyBashScripts", href: "https://github.com/SeifEldienAhmad/BashScripts" },
  { name: "Python", evidence: "Security utilities", href: "/experience/development#projects-title" },
  { name: "Metasploit", evidence: "eJPT training", href: "/experience/pentest#training-title" },
  { name: "Nmap & Wireshark", evidence: "Packet-level lab", href: "/experience/pentest#writing" },
  { name: "Burp Suite", evidence: "Jr Penetration Tester training", href: "/experience/pentest#training-title" },
  { name: "Java (Basic)", evidence: "Programming study", href: "/experience/development#skills-title" },
  { name: "Git / GitHub", evidence: "Published projects", href: "https://github.com/SeifEldienAhmad" },
];

const SOFT_SKILLS = [
  "Communication",
  "Teamwork",
  "Leadership",
  "Writing & Presentation",
  "Planning & Organization",
];

const PROJECTS = [
    {
    idx: "001",
    title: "ghost0 Assistant",
    desc: "AI-powered penetration testing assistant with local LLM integration, tool orchestration, command execution workflows, and offensive security automation features.",
    img: "/images/Projects/ghost0Assistant.png",
    tags: ["AI", "LLM", "Offensive Automation"],
    href: "https://github.com/SeifEldienAhmad/ghost0-Assistant",
  },
  {
    idx: "002",
    title: "Penetration Testing on Metasploitable2",
    desc: "GitHub write-up about a penetration test against Metasploitable2, made during an internship at YCKF.",
    img: "/images/Projects/Penetration Testing on Metasploitable2.png",
    tags: ["Penetration Testing", "Metasploitable2", "YCKF Internship"],
    href: "https://github.com/SeifEldienAhmad/Penetration-Testing-on-Metasploitable2",
  },
  {
    idx: "003",
    title: "Website Hacking Project",
    desc: "GitHub repo containing a website hacking project write-up made during an internship at YCKF.",
    img: "/images/Projects/websiteHacking.png",
    tags: ["Web App", "YCKF Internship"],
    href: "https://github.com/SeifEldienAhmad/Website-Hacking-Project-",
  },
  {
    idx: "004",
    title: "CCTV Hacking (Simulated Environment)",
    desc: "Lab-only CCTV security assessment, made during an internship at YCKF.",
    img: "/images/Projects/cctv.png",
    tags: ["IoT", "Lab Only", "YCKF Internship"],
    href: "https://github.com/SeifEldienAhmad/CCTV-Hacking-Simulated-Environment-Only-",
  },
  {
    idx: "005",
    title: "Password Cracking Write-up",
    desc: "GitHub write-up about a password cracking project made during an internship at YCKF.",
    img: "/images/Projects/passwordCrackingProject.png",
    tags: ["Password Cracking", "YCKF Internship"],
    href: "https://github.com/SeifEldienAhmad/Password-Cracking-On-Open-Source-Systems-Project",
  },
  {
    idx: "006",
    title: "Enterprise Windows Administration Journey",
    desc: "GitHub write-up documenting hands-on labs, Windows internals, and core enterprise system administration concepts.",
    img: "/images/Projects/Enterprise Windows Administration Journey.jpeg",
    tags: ["Windows", "Microsoft", "System Administration"],
    href: "https://github.com/SeifEldienAhmad/Enterprise-Windows-Administration-Journey",
  },
  {
    idx: "007",
    title: "RHSA WriteUp",
    desc: "GitHub write-up about the Red Hat System Administration course and what was learned.",
    img: "/images/Projects/rhsa.png",
    tags: ["Linux", "Red Hat"],
    href: "https://github.com/SeifEldienAhmad/RHSA-WriteUp",
  },
  {
    idx: "008",
    title: "MyBashScripts",
    desc: "A collection of useful Bash scripts to automate tasks and enhance productivity in Linux environments.",
    img: "/images/Projects/bash_scripts.png",
    tags: ["Bash", "Automation"],
    href: "https://github.com/SeifEldienAhmad/BashScripts",
  },
];

const EXPERIENCE_CARDS = [
  {
    title: "Penetration Testing",
    description: "Security research, vulnerability discovery, recon, exploitation, and hands-on labs across Linux and web targets.",
    href: "/experience/pentest",
    accent: "RED TEAM",
  },
  {
    title: "IT Support",
    description: "End-user troubleshooting, systems administration, networking basics, and practical operational support work.",
    href: "/experience/it",
    accent: "SYSTEMS",
  },
  {
    title: "Development",
    description: "Automation, scripting, tooling, and practical application building for cybersecurity and technical workflows.",
    href: "/experience/development",
    accent: "BUILD",
  },
];

const MARQUEE = [
  "RED TEAM", "PENETRATION TESTING", "OFFENSIVE SECURITY", "LINUX", "0xdaphantom",
  "RECON", "EXPLOIT", "PRIVILEGE ESCALATION", "PAYLOAD", "METASPLOIT",
];

function Portfolio() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 100, damping: 30 });
  const prefersReducedMotion = useReducedMotion();
  const [active, setActive] = useState("hero");
  const [menuOpen, setMenuOpen] = useState(false);

  // scroll spy
  useEffect(() => {
    const spy = () => {
      let current = "hero";
      NAV.forEach(({ id }) => {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 140) current = id;
      });
      setActive(current);
    };
    window.addEventListener("scroll", spy, { passive: true });
    spy();
    return () => window.removeEventListener("scroll", spy);
  }, []);

  return (
    <div className="relative min-h-screen">
      <div className="grid-bg" />
      {!prefersReducedMotion && <CursorGlow />}

      {/* scroll progress bar */}
      {!prefersReducedMotion && (
        <motion.div
          style={{ scaleX }}
          className="fixed left-0 right-0 top-0 z-[200] h-[2px] origin-left bg-red-brand"
        />
      )}

      {/* header */}
      <header className="fixed inset-x-0 top-0 z-[100] flex items-center justify-between border-b border-white/5 bg-bg/75 px-4 py-3 backdrop-blur-md sm:px-[5%] sm:py-[18px]">
        <a href="#hero" className="flex items-center gap-3 font-display font-semibold tracking-[0.06em]">
          <motion.img
            src={"logo.jpeg"}
            alt="logo"
            className="h-[48px] w-[48px] object-contain drop-shadow-[0_0_6px_var(--red-glow)]"
            whileHover={{ rotate: 8, scale: 1.08 }}
            transition={{ type: "spring", stiffness: 300 }}
          />
          <div>
            0xdaphantom
            <small className="block font-mono text-[0.62rem] font-normal tracking-[0.15em] text-text-dim">
              PENETRATION TESTER
            </small>
          </div>
        </a>
        <button
          className="font-mono text-xs text-text md:hidden"
          onClick={() => setMenuOpen((v) => !v)}
          aria-label="Toggle menu"
        >
          {menuOpen ? "CLOSE" : "MENU"}
        </button>
        <nav
          className={`${menuOpen ? "flex" : "hidden"} absolute right-0 top-full flex-col gap-1 border-b border-white/5 bg-bg/95 p-4 backdrop-blur-md md:static md:flex md:flex-row md:border-none md:bg-transparent md:p-0`}
        >
          {NAV.map((n) => (
            <a
              key={n.id}
              href={`#${n.id}`}
              onClick={() => setMenuOpen(false)}
              className={`clip-cut-sm border border-transparent px-4 py-[9px] font-mono text-[0.72rem] tracking-[0.05em] transition-all duration-200 ${
                active === n.id
                  ? "border-red-brand/30 bg-red-brand/10 text-red-brand"
                  : "text-text-dim hover:border-white/10 hover:bg-white/[0.03] hover:text-text"
              }`}
            >
              {n.label}
            </a>
          ))}
        </nav>
      </header>

      <main className="relative z-[1]">
        <Hero />
        <Marquee />
        <About />
        <Experience />
        <Projects />
        <Contact />
      </main>

      <footer className="relative z-[1] flex flex-wrap items-center justify-between gap-3 border-t border-white/5 px-4 py-6 font-mono text-[0.68rem] sm:px-[5%] sm:text-[0.72rem] text-text-dim">
        <div>© 2026 SEIF ELDIEN AHMAD MOHAMMAD "0xdaphantom" — ALL RIGHTS RESERVED</div>
        <div>
          <span className="text-red-brand">STATUS:</span>{" "}
          <motion.span animate={{ opacity: [1, 0.4, 1] }} transition={{ duration: 1.8, repeat: Infinity }}>
            OPEN TO OPPORTUNITIES
          </motion.span>
        </div>
      </footer>
    </div>
  );
}

/* ------------ Cursor glow ------------ */
function CursorGlow() {
  const x = useMotionValue(-500);
  const y = useMotionValue(-500);
  useEffect(() => {
    const move = (e: MouseEvent) => {
      x.set(e.clientX);
      y.set(e.clientY);
    };
    window.addEventListener("mousemove", move);
    return () => window.removeEventListener("mousemove", move);
  }, [x, y]);
  return (
    <motion.div
      className="pointer-events-none fixed left-0 top-0 z-[1] h-[500px] w-[500px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-40 mix-blend-screen"
      style={{
        x,
        y,
        background: "radial-gradient(circle, rgba(216,31,42,0.18), transparent 60%)",
      }}
    />
  );
}

/* ------------ HERO ------------ */
function Hero() {
  const prefersReducedMotion = useReducedMotion();
  const terminalSequences = [
    { cmd: "whoami", output: "0xdaphantom" },
    { cmd: "cat /etc/profile", output: "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin" },
    { cmd: "nmap -sS -A lab.target", output: "SIMULATION: example scan output only" },
    { cmd: "sudo msfconsole -q", output: "SIMULATION: local console preview only" },
    { cmd: "hydra -l demo -P sample.txt lab.target ssh", output: "SIMULATION: no credentials were tested" },
    { cmd: "python3 lab_example.py", output: "SIMULATION: no exploit was executed" },
    { cmd: "burpsuite --project redteam", output: "Initializing Burp Suite core... Project loaded." },
    { cmd: "wireshark -i eth0", output: "Capturing on 'eth0'..." },
    { cmd: "sqlmap -u 'https://lab.invalid/item?id=1' --dbs", output: "SIMULATION: example output only" },
    { cmd: "john --wordlist=sample.txt demo-hashes.txt", output: "SIMULATION: no password hashes were processed" },
    { cmd: "clear", output: "" }
  ];

  const [display, setDisplay] = useState("");

  useEffect(() => {
    if (prefersReducedMotion) {
      setDisplay("whoami");
      return;
    }

    let seqIdx = 0;
    let charIdx = 0;
    let isDeleting = false;
    let isShowingOutput = false;
    let isCancelled = false;

    const tick = () => {
      if (isCancelled) return;

      const currentSeq = terminalSequences[seqIdx];

      if (isShowingOutput) {
        setDisplay(`${currentSeq.cmd}\n${currentSeq.output}`);
        setTimeout(() => {
          isShowingOutput = false;
          isDeleting = true;
          tick();
        }, 2000);
        return;
      }

      if (!isDeleting) {
        charIdx++;
        setDisplay(currentSeq.cmd.slice(0, charIdx));

        if (charIdx >= currentSeq.cmd.length) {
          if (currentSeq.output) {
            setTimeout(() => {
              isShowingOutput = true;
              tick();
            }, 400);
          } else {
            isDeleting = true;
            setTimeout(tick, 1500);
          }
          return;
        }
        setTimeout(tick, 50 + Math.random() * 50);
      } else {
        charIdx--;
        setDisplay(currentSeq.cmd.slice(0, charIdx));

        if (charIdx <= 0) {
          isDeleting = false;
          seqIdx = (seqIdx + 1) % terminalSequences.length;
          setTimeout(tick, 400);
          return;
        }
        setTimeout(tick, 20);
      }
    };

    tick();
    return () => { isCancelled = true; };
  }, [prefersReducedMotion]);

  return (
    <section id="hero" className="relative flex min-h-screen items-center overflow-hidden px-4 pb-16 pt-20 sm:px-[5%] sm:pb-[100px] sm:pt-[105px]">
      <div className="grid w-full items-center gap-8 sm:gap-[60px] md:grid-cols-[1.1fr_.9fr]">

        <motion.div
          initial={{ opacity: 0, x: -40 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className="order-2 md:order-1"
        >

          <div
            aria-label="Simulated terminal animation. Commands and output are examples only; nothing is executed."
            className="clip-cut-sm mb-[26px] h-[76px] border border-white/5 bg-white/[0.02] px-4 py-2.5 font-mono text-[0.82rem] text-steel-3 overflow-hidden"
          >
            <span className="block text-[0.58rem] uppercase tracking-[0.12em] text-text-dim">
              Simulated terminal · visual demo only
            </span>
            <span className="text-red-brand">$ </span>
            
            <span>{display.split('\n')[0]}</span>
            
            {display.includes('\n') && (
              <div style={{ color: '#D81F2A' }} className="mt-0.5">
                {display.split('\n')[1]}
              </div>
            )}
            
            <span className="ml-0.5 inline-block h-[14px] w-[8px] animate-blink bg-red-brand align-middle" />
          </div>

          <h1 className="font-display text-[clamp(2rem,8vw,4.2rem)] font-bold uppercase leading-[1.02] tracking-[0.01em]">
            <GlitchText text="SEIF ELDIEN" />
            <br />
            <span className="text-red-brand">
              <GlitchText text="AHMAD" />
            </span>
          </h1>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.6 }}
            className="my-4 font-mono text-base tracking-[0.03em] text-steel-light"
          >
             0xdaphantom &nbsp;|&nbsp; Penetration Tester
          </motion.div>
          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.8 }}
            className="mb-[34px] max-w-[520px] leading-[1.75] text-text-dim"
          >
            A passionate cybersecurity student focusing on Red Teaming and penetration testing. Currently
            studying at the Faculty of Science, building hands-on skills in Linux, penetration testing, and
            offensive security.
          </motion.p>
          <div className="flex flex-wrap gap-3.5">
            <CtaButton href="#projects" variant="primary">View Projects</CtaButton>
            <CtaButton href="#contact" variant="ghost">Get In Touch</CtaButton>
          </div>

          <div className="mt-11 flex flex-wrap border-t border-white/5">
            <StatItem value={7} label="Projects" suffix="+" />
            <StatItem value={7} label="Certificates" suffix="+" />
            <StatItem value={14} label="Technical Skills" suffix="+" />
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1, ease: "easeOut" }}
          className="order-1 flex items-center justify-center md:order-2"
        >

          <motion.div
            className="clip-hex relative aspect-[1/1.05] w-[min(340px,80%)] overflow-hidden border border-white/5 sm:w-[min(420px,90%)]"
            style={{ background: "linear-gradient(160deg, var(--bg-panel-2), var(--bg-panel) 60%)" }}
            animate={{ y: [0, -10, 0] }}
            transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
          >
            <span className="absolute left-0 top-0 z-10 h-4 w-4 border-l-2 border-t-2 border-red-brand" />
            <span className="absolute right-0 top-0 z-10 h-4 w-4 border-r-2 border-t-2 border-red-brand" />
            <span className="absolute bottom-0 left-0 z-10 h-4 w-4 border-b-2 border-l-2 border-red-brand" />
            <span className="absolute bottom-0 right-0 z-10 h-4 w-4 border-b-2 border-r-2 border-red-brand" />
            <div className="absolute inset-x-0 z-[5] animate-scan h-[2px] shadow-[0_0_18px_3px_var(--red-glow)]"
              style={{ background: "linear-gradient(90deg,transparent,var(--red),transparent)" }}
            />
            <img
              src="/profile.jpeg"
              alt="Seif Eldien Ahmad Mohammad"
              className="h-full w-full object-cover"
              onError={(e) => { (e.currentTarget as HTMLImageElement).src = "logo.jpeg"; }}
            />
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}

export default Hero;

function GlitchText({ text }: { text: string }) {
  return (
    <motion.span
      className="relative inline-block"
      whileHover={{ scale: 1.02 }}
    >
      <span className="relative z-10">{text}</span>
      <span aria-hidden className="absolute inset-0 -z-0 translate-x-[2px] text-red-brand/40 mix-blend-screen animate-flicker">
        {text}
      </span>
    </motion.span>
  );
}

function CtaButton({
  href, children, variant,
}: { href: string; children: React.ReactNode; variant: "primary" | "ghost" }) {
  return (
    <motion.a
      href={href}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.97 }}
      className={`clip-cut-md inline-flex cursor-pointer items-center gap-2.5 border px-7 py-3.5 font-mono text-[0.78rem] font-semibold uppercase tracking-[0.08em] transition-colors duration-200 ${
        variant === "primary"
          ? "border-transparent bg-red-brand text-[#0a0a0a] hover:bg-[#ef2a36] hover:shadow-[0_0_24px_var(--red-glow)]"
          : "border-steel-2 text-text hover:border-red-brand hover:text-red-brand"
      }`}
    >
      {children}
    </motion.a>
  );
}

function StatItem({ value, label, suffix = "" }: { value: number; label: string; suffix?: string }) {
  const prefersReducedMotion = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true });
  const mv = useMotionValue(0);
  const rounded = useTransform(mv, (v) => Math.round(v));
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    if (!inView) return;
    if (prefersReducedMotion) {
      setDisplay(value);
      return;
    }
    const controls = animate(mv, value, { duration: 1.4, ease: "easeOut" });
    const unsub = rounded.on("change", (v) => setDisplay(v));
    return () => { controls.stop(); unsub(); };
  }, [inView, value, mv, rounded, prefersReducedMotion]);

  return (
    <div ref={ref} className="flex-1 border-r border-white/5 px-5 pt-[18px] last:border-r-0 max-sm:flex-[1_1_50%] max-sm:border-b max-sm:pb-3.5">
      <b className="block font-display text-[1.7rem] text-text">
        {display}{suffix}
      </b>
      <span className="font-mono text-[0.68rem] uppercase tracking-[0.08em] text-text-dim">{label}</span>
    </div>
  );
}

/* ------------ Marquee ------------ */
function Marquee() {
  const row = [...MARQUEE, ...MARQUEE];
  return (
    <div className="relative z-[1] overflow-hidden border-y border-white/5 bg-bg-panel/40 py-4">
      <div className="flex w-max animate-marquee gap-10 font-display text-lg uppercase tracking-[0.2em] text-text-dim">
        {row.map((t, i) => (
          <span key={i} className="flex items-center gap-10">
            {t}
            <span className="h-1.5 w-1.5 rotate-45 bg-red-brand" />
          </span>
        ))}
      </div>
    </div>
  );
}

/* ------------ ABOUT ------------ */
function About() {
  return (
    <Section id="about" eyebrow="01 / About" title="Who's Behind The Keyboard" sub="A quick rundown of my background and the toolset I bring to every engagement.">
      <div className="grid gap-10 sm:gap-[70px] md:grid-cols-[.85fr_1.15fr]">
        <FadeUp>
          <div className="space-y-4 text-text-dim [&_b]:text-text [&_b]:font-semibold [&_p]:leading-[1.85]">
            <p>My official name is <b>Seif Eldien Ahmad Mohammad</b>, known online as <b>0xdaphantom</b>. I'm a cybersecurity student at the Faculty of Science, focused on Red Teaming and penetration testing.</p>
            <p>I'm building hands-on offensive security skills through internships, self-directed labs, and write-ups — covering everything from password cracking and wireless attacks to full penetration tests against vulnerable machines.</p>
            <p>Alongside the technical work, I put real value on communication and teamwork — the parts of security work that turn a good finding into a fixed one.</p>
          </div>

          <SkillBlock title="Soft Skills">
            <TagCloud tags={SOFT_SKILLS} />
          </SkillBlock>
        </FadeUp>

        <FadeUp delay={0.15}>
          <SkillBlock title="Technical Skills">
            <SkillEvidence skills={TECH_SKILLS} />
          </SkillBlock>
          <SkillBlock title="Follow / Connect">
            <div className="flex flex-wrap gap-2.5">
              {[
                ["GitHub", "https://github.com/SeifEldeinAhmad"],
                ["LinkedIn", "https://www.linkedin.com/in/seifeldienahmad/"],
                ["Dev.to", "https://dev.to/seifeldienahmad"],
                ["Medium", "https://medium.com/@seifeldienahmad"],
                ["Credly", "https://www.credly.com/users/seif-eldien-ahmad-mohammad"],
              ].map(([label, href]) => (
                <motion.a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener"
                  whileHover={{ y: -3, borderColor: "rgba(216,31,42,0.5)", color: "#fff" }}
                  className="clip-cut-sm border border-white/10 bg-bg-panel px-3.5 py-2 font-mono text-[0.72rem] text-steel-light"
                >
                  {label}
                </motion.a>
              ))}
            </div>
          </SkillBlock>
        </FadeUp>
      </div>
    </Section>
  );
}

function SkillBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-8">
      <h4 className="mb-4 border-b border-white/5 pb-2 font-mono text-[0.7rem] uppercase tracking-[0.15em] text-red-brand">
        {title}
      </h4>
      {children}
    </div>
  );
}

function TagCloud({ tags }: { tags: string[] }) {
  return (
    <div className="flex flex-wrap gap-2.5">
      {tags.map((t, i) => (
        <motion.span
          key={t}
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: i * 0.03 }}
          whileHover={{ y: -3, borderColor: "rgba(216,31,42,0.5)", color: "#fff" }}
          className="clip-cut-sm border border-white/10 bg-bg-panel px-3.5 py-2 font-mono text-[0.72rem] text-steel-light"
        >
          {t}
        </motion.span>
      ))}
    </div>
  );
}

function SkillEvidence({
  skills,
}: {
  skills: { name: string; evidence: string; href: string }[];
}) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {skills.map((skill) => (
        <li key={skill.name}>
          <a
            href={skill.href}
            target={skill.href.startsWith("https://") ? "_blank" : undefined}
            rel={skill.href.startsWith("https://") ? "noopener noreferrer" : undefined}
            className="group flex h-full flex-col border border-white/10 bg-bg-panel px-3.5 py-3 transition-colors hover:border-red-brand/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-brand"
          >
            <span className="font-mono text-[0.72rem] text-steel-light transition-colors group-hover:text-text">
              {skill.name}
            </span>
            <span className="mt-1 text-xs text-text-dim">
              Evidence: {skill.evidence}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/* ------------ EXPERIENCE ------------ */
function Experience() {
  return (
    <Section id="experience" eyebrow="02 / Experience" title="Experience" sub="A focused overview of the workstreams I develop in across security, support, and software engineering.">
      <div className="grid gap-6 md:grid-cols-3">
        {EXPERIENCE_CARDS.map((card, i) => (
          <motion.a
            key={card.title}
            href={card.href}
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ delay: i * 0.08, duration: 0.5 }}
            whileHover={{ y: -8 }}
            className="clip-cut-lg group flex min-h-[260px] flex-col justify-between overflow-hidden border border-white/5 bg-bg-panel p-6 transition-[border-color,box-shadow] duration-300 hover:border-red-brand/40 hover:shadow-[0_0_24px_rgba(216,31,42,0.08)]"
          >
            <div>
              <span className="font-mono text-[0.72rem] tracking-[0.12em] text-red-brand">// {card.accent}</span>
              <h3 className="mt-5 font-display text-[1.6rem] uppercase leading-tight">{card.title}</h3>
            </div>
            <p className="mt-4 text-[0.9rem] leading-[1.8] text-text-dim">{card.description}</p>
            <span className="mt-6 inline-flex items-center gap-2 font-mono text-[0.75rem] text-text transition-colors group-hover:text-red-brand">
              Explore
              <motion.span
                className="inline-block"
                animate={{ x: [0, 4, 0] }}
                transition={{ duration: 1.6, repeat: Infinity }}
              >→</motion.span>
            </span>
          </motion.a>
        ))}
      </div>
    </Section>
  );
}

function Projects() {
  return (
    <Section
      id="projects"
      eyebrow="03 / Selected work"
      title="Projects & Labs"
      sub="A selection of practical security, administration, and scripting work."
    >
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {PROJECTS.map((project) => (
          <motion.article
            key={project.idx}
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-40px" }}
            transition={{ duration: 0.45 }}
            className="group flex h-full flex-col overflow-hidden border border-white/8 bg-bg-panel transition-colors hover:border-red-brand/40"
          >
            <div className="aspect-video overflow-hidden bg-black/40">
              <img
                src={project.img}
                alt={`${project.title} project preview`}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
            </div>
            <div className="flex flex-1 flex-col p-4">
              <span className="font-mono text-[0.62rem] tracking-[0.12em] text-red-brand">
                PROJECT {project.idx}
              </span>
              <h3 className="mt-2 font-display text-base font-semibold leading-snug text-text">
                {project.title}
              </h3>
              <p className="mt-3 flex-1 text-sm leading-6 text-text-dim">
                {project.desc}
              </p>
              <ul aria-label="Project topics" className="mt-4 flex flex-wrap gap-1.5">
                {project.tags.map((tag) => (
                  <li
                    key={tag}
                    className="border border-white/10 px-2 py-1 font-mono text-[0.58rem] uppercase tracking-[0.05em] text-text-dim"
                  >
                    {tag}
                  </li>
                ))}
              </ul>
              <a
                href={project.href}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 inline-flex w-fit items-center font-mono text-[0.66rem] uppercase tracking-[0.08em] text-red-brand hover:text-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-brand"
              >
                View project →
              </a>
            </div>
          </motion.article>
        ))}
      </div>
    </Section>
  );
}

/* ------------ CONTACT ------------ */
function Contact() {
  const [formStatus, setFormStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const submissionInProgress = useRef(false);
  return (
    <Section id="contact" eyebrow="04 / Contact" title="Let's Talk Security" sub="Have an engagement in mind, a vulnerability to report, or just want to talk shop? Reach out.">
      <div className="grid gap-10 sm:gap-[70px] md:grid-cols-[0.9fr_1.1fr]">
        <FadeUp>
          <p className="mb-7 max-w-[440px] leading-[1.8] text-text-dim">
            Open to internships, collaborations, and conversations about Red Teaming, penetration testing,
            and offensive security. Reach out directly:
          </p>
          <div className="flex flex-col gap-4">
            {[
              ["in", "linkedin.com/in/seifeldienahmad", "https://www.linkedin.com/in/seifeldienahmad/"],
              ["gh", "github.com/SeifEldeinAhmad", "https://github.com/SeifEldeinAhmad"],
              ["dv", "dev.to/seifeldienahmad", "https://dev.to/seifeldienahmad"],
              ["md", "medium.com/@seifeldienahmad", "https://medium.com/@seifeldienahmad"],
            ].map(([ico, label, href]) => (
              <motion.a
                key={href}
                href={href}
                target="_blank"
                rel="noopener"
                whileHover={{ x: 6, borderColor: "rgba(216,31,42,0.5)" }}
                className="clip-cut-sm flex items-center gap-3.5 border border-white/5 bg-bg-panel px-4 py-3.5 font-mono text-[0.85rem] text-text"
              >
                <span className="flex h-8 w-8 items-center justify-center border border-red-brand/40 bg-red-brand/10 font-mono text-[0.7rem] uppercase text-red-brand">
                  {ico}
                </span>
                {label}
              </motion.a>
            ))}
          </div>
        </FadeUp>

        <FadeUp delay={0.15}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (submissionInProgress.current) return;

              submissionInProgress.current = true;
              setFormStatus("submitting");
              const form = e.currentTarget;
              const formData = new FormData(form);

              try {
                const response = await fetch("https://formspree.io/f/mbdvwkzl", {
                  method: "POST",
                  body: formData,
                  headers: { Accept: "application/json" },
                });
                if (!response.ok) {
                  setFormStatus("error");
                  return;
                }
                form.reset();
                setFormStatus("success");
              } catch (error) {
                console.error("Contact form submission failed", error);
                setFormStatus("error");
              } finally {
                submissionInProgress.current = false;
              }
            }}
            className="clip-cut-lg space-y-5 border border-white/5 bg-bg-panel p-7"
          >
            {[
              { id: "name", label: "Name", type: "text", placeholder: "Your name" },
              { id: "email", label: "Email", type: "email", placeholder: "you@company.com" },
            ].map((f) => (
              <div key={f.id} className="flex flex-col gap-2">
                <label htmlFor={f.id} className="font-mono text-[0.7rem] uppercase tracking-[0.1em] text-text-dim">
                  {f.label}
                </label>
                <input
                  id={f.id}
                  name={f.id}
                  type={f.type}
                  placeholder={f.placeholder}
                  required
                  minLength={f.id === "name" ? 2 : undefined}
                  maxLength={f.id === "name" ? 80 : 254}
                  autoComplete={f.id === "name" ? "name" : "email"}
                  className="clip-cut-sm border border-white/10 bg-bg px-4 py-3 font-mono text-sm text-text outline-none transition-colors focus:border-red-brand"
                />
              </div>
            ))}
            <div className="flex flex-col gap-2">
              <label htmlFor="message" className="font-mono text-[0.7rem] uppercase tracking-[0.1em] text-text-dim">
                Message
              </label>
              <textarea
                id="message"
                name="message"
                placeholder="Tell me about the engagement..."
                required
                minLength={10}
                maxLength={5000}
                rows={5}
                className="clip-cut-sm resize-none border border-white/10 bg-bg px-4 py-3 font-mono text-sm text-text outline-none transition-colors focus:border-red-brand"
              />
            </div>
            <motion.button
              type="submit"
              disabled={formStatus === "submitting"}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.97 }}
              className="clip-cut-md inline-flex items-center gap-2.5 bg-red-brand px-7 py-3.5 font-mono text-[0.78rem] font-semibold uppercase tracking-[0.08em] text-[#0a0a0a] transition-shadow hover:shadow-[0_0_24px_var(--red-glow)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {formStatus === "submitting"
                ? "Submitting…"
                : formStatus === "success"
                  ? "Message Submitted ✓"
                  : "Send Message"}
            </motion.button>
            <p
              aria-live="polite"
              role={formStatus === "error" ? "alert" : "status"}
              className="min-h-5 text-sm text-text-dim"
            >
              {formStatus === "success" &&
                "The form service accepted your message."}
              {formStatus === "error" &&
                "The message could not be submitted. Please try again or contact me through a social link."}
            </p>
          </form>
        </FadeUp>
      </div>
    </Section>
  );
}

/* ------------ Section wrapper + helpers ------------ */
function Section({
  id, eyebrow, title, sub, children,
}: { id: string; eyebrow: string; title: string; sub: string; children: React.ReactNode }) {
  return (
    <section id={id} className="relative z-[1] px-4 pb-16 pt-20 sm:px-[5%] sm:pb-[100px] sm:pt-[130px]">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-100px" }}
        transition={{ duration: 0.6 }}
      >
        <div className="mb-4 flex items-center gap-2.5 font-mono text-[0.72rem] uppercase tracking-[0.2em] text-red-brand">
          <span className="h-px w-6 bg-red-brand" /> {eyebrow}
        </div>
        <h2 className="mb-3.5 font-display text-[clamp(1.8rem,4vw,2.8rem)] font-bold uppercase tracking-[0.01em]">
          {title}
        </h2>
        <p className="mb-14 max-w-[560px] text-[0.98rem] leading-[1.7] text-text-dim">{sub}</p>
      </motion.div>
      {children}
    </section>
  );
}

function FadeUp({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.6, delay }}
    >
      {children}
    </motion.div>
  );
}
