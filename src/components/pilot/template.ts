export const core = `
<a class="skip" href="#logiciel">Aller au logiciel</a>
<div id="oPaper" aria-hidden="true"></div>
<div id="oMark" aria-hidden="true"><svg viewBox="0 0 215 64" fill="none" xmlns="http://www.w3.org/2000/svg"><path pathLength="1" d="M5.5 47.5 V22 H17 C23.2 22 27 25.8 27 30.5 C27 35.2 23.2 39 17 39 H11 C16 39 18.5 43 21 47 C23.8 51.5 27 55.5 33 55.5" stroke="#14151A" stroke-width="5.6" stroke-linecap="round" stroke-linejoin="round"/><path pathLength="1" d="M29 55.5 H196" stroke="#D2381F" stroke-width="5.6" stroke-linecap="round"/><circle cx="205" cy="55.5" r="6.5" stroke="#D2381F" stroke-width="4.4"/><path d="M53.6 50V19.2H58.88V50ZM34.12 50V19.2H39.4V50ZM38.62 36.43V32.14H54.58V36.43Z" fill="#14151A"/><path d="M73.47 50V19.2H84.54Q88.27 19.2 90.7 20.46Q93.14 21.71 94.32 23.83Q95.49 25.94 95.49 28.66Q95.49 31.19 94.34 33.33Q93.18 35.46 90.76 36.78Q88.35 38.09 84.54 38.09H78.75V50ZM78.75 33.79H84.3Q87.39 33.79 88.75 32.38Q90.11 30.97 90.11 28.66Q90.11 26.22 88.75 24.87Q87.39 23.52 84.3 23.52H78.75ZM98.89 50V27.82H104.17V50ZM101.54 24.3Q100.08 24.3 99.14 23.41Q98.21 22.52 98.21 21.18Q98.21 19.83 99.14 18.96Q100.08 18.1 101.54 18.1Q103 18.1 103.94 18.96Q104.89 19.83 104.89 21.18Q104.89 22.52 103.94 23.41Q103 24.3 101.54 24.3ZM109.12 50V18.32H114.4V50ZM129.4 50.53Q126.26 50.53 123.74 49.06Q121.22 47.6 119.78 44.98Q118.33 42.36 118.33 38.96Q118.33 35.46 119.79 32.84Q121.25 30.21 123.77 28.75Q126.29 27.3 129.43 27.3Q132.67 27.3 135.17 28.75Q137.66 30.21 139.13 32.84Q140.6 35.46 140.6 38.91Q140.6 42.36 139.12 44.98Q137.64 47.6 135.13 49.06Q132.62 50.53 129.4 50.53ZM129.42 45.98Q131 45.98 132.3 45.18Q133.6 44.39 134.41 42.81Q135.21 41.23 135.21 38.91Q135.21 36.57 134.42 35Q133.63 33.43 132.34 32.64Q131.06 31.85 129.45 31.85Q127.91 31.85 126.59 32.64Q125.26 33.43 124.49 35Q123.72 36.57 123.72 38.91Q123.72 41.23 124.5 42.81Q125.28 44.39 126.57 45.18Q127.86 45.98 129.42 45.98ZM153.26 50Q151.04 50 149.38 49.3Q147.72 48.6 146.81 46.98Q145.9 45.35 145.9 42.55V32.24H142.07V27.82H145.9L146.5 21.96H151.17V27.82H157.17V32.24H151.18V42.58Q151.18 44.25 151.89 44.88Q152.6 45.5 154.35 45.5H157.07V50Z" fill="#D2381F"/></svg></div>
<header class="mast outside">
  <div class="wrap row between">
    <a class="brand" href="/" aria-label="RH Pilot, accueil"><img src="/pilot/signature.svg" width="115" height="35" alt="RH Pilot"></a>
    <nav id="nav" aria-label="Navigation principale">
      <details>
        <summary>Le logiciel <i data-icon="down"></i></summary>
        <div class="menu">
          <a href="/services"><i data-icon="list"></i>Tous les outils</a><button data-go="day"><i data-icon="overview"></i>Tableau de bord</button>
          <button data-go="timeline"><i data-icon="route"></i>Parcours RH</button>
          <button data-go="people"><i data-icon="users"></i>Dossiers des salariés</button>
          <button data-go="calendar"><i data-icon="calendar"></i>Calendrier</button><button data-go="attendance"><i data-icon="timeline"></i>Présences de l’équipe</button><button data-go="docs"><i data-icon="file"></i>Documents</button><a href="/#conges"><i data-icon="sun"></i>Congés et absences</a>
          <a href="/espace-salarie"><i data-icon="phone"></i>Espace salarié</a>
        </div>
      </details>
      <a href="/gestion-paie">Paie</a>
      <a href="/tarifs">Tarifs</a>
      <a href="/tutoriels">Tutoriels</a>
      <details>
        <summary>Ressources <i data-icon="down"></i></summary>
        <div class="menu">
          <a href="/ressources">Articles RH</a><a href="/questions">Questions fréquentes</a><a href="/contact">Contact</a>
        </div>
      </details>
      <a href="/a-propos">À propos</a>
      <a class="mobileOnly" href="/sign-in">Connexion</a>
    </nav>
    <div class="auth row">
      <a href="/sign-in">Connexion</a>
      <a class="button" href="/sign-up"><span class="fullJoin">Créer mon espace</span><span class="shortJoin">S’inscrire</span></a>
      <button id="hamburger" aria-controls="nav" aria-expanded="false" aria-label="Menu" class="mobileOnly"><i data-icon="menu"></i></button>
    </div>
  </div>
</header>
<main id="publicPage" class="outside" hidden></main>
<main id="accueil">
 <div class="vermilion">
  <section class="theatre outside" aria-labelledby="headline">
   <div class="scene wrap" aria-hidden="true">
     <div class="person left"><img alt="" src="/illustrations/personnages/pointe-idee.svg"><div class="pin"></div>
       <svg viewBox="0 0 40 40" class="spark"><path d="M14 18l-9 -5m19 0l-2 -10m11 10l5 -7" stroke-width="3.1" fill="none" stroke="#fff" stroke-linecap="round"/></svg>
     </div>
     <div class="person right"><img alt="" src="/illustrations/personnages/chapeau-explique.svg"><div class="pin"></div></div>
     <img src="/pilot/plant.svg" alt="" class="plant">
     <img src="/pilot/archives.svg" alt="" class="archives">
   </div>
   <svg class="thread" aria-hidden="true"><path id="string" fill="none" stroke="#ffede3" stroke-linecap="round" stroke-width="2.8" pathLength="1"></path></svg>
   <svg class="mail" viewBox="0 0 70 56" fill="none" stroke="#191a1d" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
     <path d="M8 11L60 8L63 43L9 46Z" fill="#17181c"/>
     <path d="M5 8L59 6L61 41L7 44Z" fill="#fffdf7"/>
     <path d="M8 42L28 22M60 40L38 22M6 9L31 28Q33 30 36 27L58 7" fill="#fffdf7"/>
     <path d="M6 10L32 32L58 9L35 28Q33 30 31 28Z" fill="#17181c" stroke="none"/>
   </svg>
   <div class="copy">
     <h1 id="headline">Gardez le fil.</h1>
     <p>Avec RH Pilot, suivez les démarches et les échéances de chaque salarié, de l’embauche à la paie.</p>
     <div class="cta row">
       <button class="button" data-go="day">Essayer sans compte</button>
       <button id="watch"><i data-icon="playCircle"></i>Voir la démo</button>
     </div>
   </div>
  </section>
  <div class="app-space wrap" id="logiciel">
   <section id="workspace" aria-label="Démonstration interactive de RH Pilot">
     <div id="shell">
       <nav class="rail" aria-label="Espace de démonstration" id="rail"></nav>
       <div class="desk">
        <div id="tools"></div>
        <div id="board"></div>
       </div>
     </div>
     <div id="underBar"><span>Démonstration · Données fictives</span></div>
     <div id="veil"></div>
     <div id="pointer" aria-hidden="true"><svg viewBox="0 0 32 36"><path d="M3 2L5 29L12 21L19 33L25 29L18 17L29 16Z" stroke="white" fill="#17181c" stroke-width="2" stroke-linejoin="round"/></svg></div>
     <div id="player"></div>
   </section>
   <div class="announce" role="status" aria-live="polite"></div>
  </div>
 </div>
 <section class="chapter outside wrap" id="conges">
   <div class="caseText">
     <h2>Julie demande<br>quatre jours de congé.</h2>
     <div id="request"></div>
   </div>
   <div class="illustration">
    <svg class="redString" viewBox="0 0 720 380" fill="none" aria-hidden="true"><path stroke="#d33922" stroke-width="3" d="M1 299C71 330 189 309 169 257C152 213 93 283 186 294C351 332 479 198 624 109C737 50 779 245 917 146"/><circle cx="3" cy="299" r="8" fill="#fff" stroke="#d33922" stroke-width="3"/></svg>
    <div class="mobileMock" id="phone"></div>
    <img src="/illustrations/personnages/marche-telephone.svg" alt="" width="246" height="677" class="julie">
   </div>
 </section>
 <section class="origin outside" id="histoire">
   <div class="wrap">
    <div><h2>Le terrain comme<br>point de départ.</h2></div>
    <div>
     <p>Dans les treize cabinets d’ophtalmologie où j’ai travaillé, une même question revenait chaque semaine. Qu’est-ce qu’il reste à faire, et qui s’en occupe&nbsp;?</p>
     <p>Les réponses étaient réparties entre des fichiers, des e-mails et des agendas. C’est de là qu’est né RH Pilot.</p>
     <p class="signature">Aimen El Housseini</p>
     <a class="underline" href="/a-propos">Lire l’histoire du projet</a>
    </div>
   </div>
 </section>
</main>
<dialog id="modal"></dialog>`;
export const footer = `<footer class="outside wrap">
  <a class="brand" href="/"><img src="/pilot/signature.svg" alt="RH Pilot" width="114" height="34"></a>
  <div><a href="/services">Logiciel</a><a href="/espace-salarie">Espace salarié</a><a href="/espace/connexion">Connexion salarié</a><a href="/contact">Contact</a><a href="/securite">Sécurité</a><a href="/mentions-legales">Mentions légales</a><a href="/confidentialite">Confidentialité</a></div>
  <div class="legalLinks"><a href="/cgu">CGU</a><a href="/cgv">CGV</a><a href="/dpa">Traitement des données</a><a href="/cookies">Cookies</a><button type="button" data-consent>Gérer mes cookies</button></div>
  <span class="endCity">Montpellier, France <button type="button" id="replayIntro">Revoir l’introduction</button></span>
</footer>

`;
export const prepaint =
  "(function(){\n var host=document.currentScript.closest('.pilot-seven');\n if(!host||location.pathname!=='/'||(location.hash&&location.hash!=='#intro')||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;\n try{if(location.hash!=='#intro'&&sessionStorage.getItem('rhp-opening-v7'))return}catch{}\n host.classList.add('opening');\n var controller=new AbortController();\n var finish=function(){host.classList.remove('opening');controller.abort()};\n host.cancelOpening=finish;\n ['pointerdown','keydown','wheel','touchstart'].forEach(function(k){window.addEventListener(k,finish,{capture:true,passive:true,signal:controller.signal})});\n setTimeout(finish,4200);\n})();";
