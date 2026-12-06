"use client";

import Link from "next/link";
import { ArrowDown, ArrowUpRight, Heart, Sparkles } from "lucide-react";
import { motion } from "framer-motion";

export default function HomePage() {
  return (
    <main>
      <header className="topbar page-shell">
        <Link className="wordmark" href="/">OTHER HALF</Link>
        <span className="top-note">A LITTLE PHOTO BOOTH FOR TWO</span>
        <Link className="top-link" href="/create">MAKE A MEMORY <ArrowUpRight size={14} /></Link>
      </header>
      <section className="hero page-shell">
        <motion.div className="hero-copy" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .65 }}>
          <p className="eyebrow"><Sparkles size={13} /> A LITTLE SOMETHING, FROM FAR AWAY</p>
          <h1 className="serif">YOUR HALF<br />IS <em>READY.</em></h1>
          <p className="hero-text">A tiny photo booth for two people who wish they were in the same room. Take four pictures, send a link, and let your person take their half.</p>
          <Link className="pill-button" href="/create">CREATE YOUR PHOTOBOOTH <ArrowUpRight size={15} /></Link>
          <div className="hero-foot"><Heart size={13} /> MADE FOR YOUR FAVOURITE PERSON</div>
        </motion.div>
        <motion.div className="hero-art" aria-label="Illustration of a vintage photobooth strip" initial={{ opacity: 0, rotate: 1 }} animate={{ opacity: 1, rotate: 0 }} transition={{ duration: .8, delay: .12 }}>
          <span className="star star-one">✳</span><span className="star star-two">✦</span>
          <div className="strip-shadow">
            <div className="film-strip">
              {["A", "B", "C", "D"].map((letter, index) => (
                <div className={`film-frame frame-${index + 1}`} key={letter}>
                  <span>{letter}</span><i />
                </div>
              ))}
              <p>YOU + ME, SOMEWHERE</p>
            </div>
          </div>
          <span className="art-caption">FOUR FRAMES, TWO HEARTS <ArrowDown size={13} /></span>
        </motion.div>
      </section>
      <section className="how page-shell">
        <div><p className="eyebrow">01 / YOUR HALF</p><p className="serif">Strike four little poses.</p></div>
        <div><p className="eyebrow">02 / THEIR HALF</p><p className="serif">Send a link across the miles.</p></div>
        <div><p className="eyebrow">03 / A KEEPSAKE</p><p className="serif">Get your matching photo strip.</p></div>
      </section>
      <footer className="page-shell footer"><span>YOUR PHOTOS ARE PRIVATE · MEMORIES LAST 30 DAYS</span><Link href="/create">BEGIN YOUR PHOTO BOOTH <ArrowUpRight size={13} /></Link></footer>
      <style jsx>{`
        .topbar{height:88px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid rgba(23,22,21,.14)}
        .wordmark{text-decoration:none}.top-note,.top-link{font-size:.62rem;letter-spacing:.14em}.top-link{display:flex;align-items:center;gap:7px;text-decoration:none}
        .hero{min-height:600px;display:grid;grid-template-columns:1fr 1fr;align-items:center;gap:35px;padding-top:55px;padding-bottom:58px}
        .hero-copy{position:relative;z-index:1}.hero-copy .eyebrow{display:flex;align-items:center;gap:9px;color:#625756}
        h1{font-size:clamp(5rem,10vw,9rem);line-height:.77;letter-spacing:-.085em;font-weight:400;margin:31px 0 25px}
        h1 em{font-weight:400;color:#8f4e52}.hero-text{max-width:380px;color:#534949;font-size:1rem;line-height:1.75;margin-bottom:26px}
        .hero-foot{display:flex;align-items:center;gap:8px;margin-top:27px;font-size:.57rem;letter-spacing:.15em}
        .hero-art{min-height:475px;display:grid;place-items:center;position:relative}
        .strip-shadow{transform:rotate(5deg);padding:17px;background:#edd3d0;box-shadow:0 25px 55px rgba(67,40,40,.16);position:relative}
        .film-strip{width:218px;background:#fffaf3;padding:11px 11px 8px;display:grid;gap:7px;box-shadow:0 6px 15px rgba(30,20,20,.16)}
        .film-frame{height:104px;position:relative;overflow:hidden;background:linear-gradient(142deg,#b6a6a1,#796a67 45%,#d1c4bc)}
        .film-frame:before{content:"";position:absolute;width:60px;height:60px;border-radius:50%;background:#c9bcb7;top:15px;left:calc(50% - 30px)}
        .film-frame i{position:absolute;width:120px;height:58px;border-radius:60% 60% 0 0;background:#504749;bottom:-20px;left:calc(50% - 60px)}
        .frame-2{background:linear-gradient(140deg,#d4c6bf,#8b7775 55%,#c6b6b0)}.frame-3{background:linear-gradient(140deg,#b8aaa4,#726264 53%,#d4c2b9)}.frame-4{background:linear-gradient(140deg,#d5c7bd,#847573 53%,#b4a39c)}
        .film-frame:nth-child(even):before{left:calc(50% - 20px)}.film-frame span{position:absolute;z-index:2;right:9px;bottom:5px;color:#fff;font:italic 10px Georgia}
        .film-strip p{text-align:center;font:italic 9px Georgia;letter-spacing:.09em;margin:4px 0 0}
        .art-caption{position:absolute;bottom:25px;right:7%;display:flex;align-items:center;gap:9px;font-size:.56rem;letter-spacing:.15em}
        .star-one{top:12%;left:17%;font-size:1.6rem}.star-two{top:25%;right:12%}
        .how{display:grid;grid-template-columns:repeat(3,1fr);gap:30px;border-top:1px solid rgba(23,22,21,.17);padding:25px 0 40px}
        .how .serif{font-size:1.15rem;margin:10px 0 0}.how .eyebrow{color:#665b5a}
        .footer{min-height:75px;border-top:1px solid rgba(23,22,21,.15);display:flex;align-items:center;justify-content:space-between;font-size:.56rem;letter-spacing:.12em}
        .footer a{display:flex;gap:7px;align-items:center;text-decoration:none}
        @media(max-width:760px){.topbar{height:68px}.top-note{display:none}.hero{grid-template-columns:1fr;min-height:auto;padding-top:65px;gap:0}.hero-art{min-height:440px}.film-strip{width:190px}.film-frame{height:94px}.how{gap:15px}.how .serif{font-size:1rem}}
        @media(max-width:500px){h1{font-size:clamp(4.5rem,20vw,6.6rem)}.hero{padding-top:48px}.hero-art{min-height:370px}.film-strip{width:170px}.film-frame{height:83px}.how{grid-template-columns:1fr;gap:22px;padding-bottom:30px}.footer{align-items:flex-start;justify-content:center;flex-direction:column;gap:8px;padding:17px 0}}
      `}</style>
    </main>
  );
}
