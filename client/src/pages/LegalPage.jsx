import { useNavigate } from "react-router-dom";
import logo from "../assets/my-calendar.png";

const LegalPage = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_center,#2a2a2a_0%,#0a0a0a_100%)] text-white">
      <header className="fixed top-0 left-0 right-0 z-50 flex justify-between items-center p-4 md:p-6 bg-black/30 backdrop-blur-lg shadow-lg">
        <button
          onClick={() => navigate("/")}
          className="flex items-center gap-3 hover:opacity-80 transition-opacity"
        >
          <img src={logo} alt="Logo" className="w-10 h-10" />
          <h1 className="text-xl md:text-2xl font-extrabold tracking-tight">Sillon</h1>
        </button>
      </header>

      <main className="max-w-3xl mx-auto px-4 md:px-8 pt-24 md:pt-32 pb-16 break-words">
        <h2 className="text-3xl md:text-4xl font-extrabold mb-2 bg-clip-text text-transparent bg-gradient-to-r from-white to-[#f4ede0]">
          Politique de confidentialité
        </h2>
        <p className="text-gray-400 text-sm mb-10">Dernière mise à jour : décembre 2026</p>

        <div className="space-y-8 text-gray-300 text-base leading-relaxed">

          <section>
            <h3 className="text-xl font-bold text-[#f4ede0] mb-3">1. Introduction</h3>
            <p>
              Sillon (<strong className="text-white">www.spotcalendar.fr</strong>) est une application web gratuite
              qui vous permet de visualiser les nouvelles sorties musicales de vos artistes dans un calendrier. Vous pouvez
              l’utiliser <strong className="text-white">sans compte</strong> ou en vous connectant avec Spotify. Cette
              politique explique quelles données nous traitons dans chaque cas, comment nous les utilisons et vos droits.
            </p>
          </section>

          <section>
            <h3 className="text-xl font-bold text-[#f4ede0] mb-3">2. Données collectées</h3>

            <h4 className="font-semibold text-white mb-2">Utilisation sans compte</h4>
            <p className="mb-3">
              Aucun compte n’est créé et aucune donnée personnelle n’est enregistrée sur nos serveurs. Votre liste
              d’artistes est stockée uniquement dans votre navigateur (<code className="bg-white/10 px-1 rounded text-sm">localStorage</code>).
              Pour afficher les sorties, votre navigateur envoie à notre serveur :
            </p>
            <ul className="list-disc list-inside space-y-2 pl-2">
              <li><strong className="text-white">Les identifiants Spotify de vos artistes</strong> et <strong className="text-white">vos recherches</strong>, pour récupérer les informations publiques du catalogue Spotify.</li>
              <li><strong className="text-white">Le lien d’une playlist Spotify publique</strong>, si vous utilisez l’import de playlist, pour en extraire les artistes.</li>
            </ul>
            <p className="mt-3">
              Ces informations ne sont pas enregistrées en base de données. Les réponses peuvent être gardées en cache dans la
              mémoire du serveur pendant quelques heures au maximum pour limiter les appels aux API, puis sont effacées.
              Votre adresse IP est utilisée temporairement (15 minutes) pour limiter les abus.
            </p>

            <p className="mt-3">
              <strong className="text-white">Récap hebdomadaire par e-mail (optionnel).</strong> Si vous vous y abonnez,
              nous enregistrons sur nos serveurs votre adresse e-mail et les identifiants Spotify de vos artistes, jusqu’à
              votre désabonnement (lien présent dans chaque e-mail ou interrupteur dans l’application). Les inscriptions non
              confirmées sont supprimées au bout de 48 heures. Les e-mails sont envoyés par notre prestataire Resend.
            </p>

            <h4 className="font-semibold text-white mt-6 mb-2">Connexion avec Spotify</h4>
            <p className="mb-3">Lors de votre connexion via Spotify, nous collectons :</p>
            <ul className="list-disc list-inside space-y-2 pl-2">
              <li><strong className="text-white">Identifiant Spotify</strong> — pour vous identifier de façon unique.</li>
              <li><strong className="text-white">Adresse e-mail</strong> — pour vous envoyer les notifications hebdomadaires de sorties manquées (si vous les activez).</li>
              <li><strong className="text-white">Refresh token Spotify</strong> — pour maintenir votre session et accéder à vos données Spotify sans vous redemander de vous connecter.</li>
            </ul>
            <p className="mt-3">
              Nous n’avons pas accès à votre mot de passe Spotify. L’authentification est gérée entièrement par Spotify via OAuth 2.0.
            </p>
          </section>

          <section>
            <h3 className="text-xl font-bold text-[#f4ede0] mb-3">3. Utilisation des données</h3>
            <p className="mb-3">Vos données sont utilisées uniquement pour :</p>
            <ul className="list-disc list-inside space-y-2 pl-2">
              <li>Afficher votre calendrier de sorties musicales personnalisé.</li>
              <li>Importer les artistes d’une playlist Spotify publique, à votre demande.</li>
              <li>Vous envoyer un e-mail hebdomadaire récapitulatif des nouvelles sorties de vos artistes suivis (uniquement si vous activez cette option).</li>
            </ul>
            <p className="mt-3">
              Nous ne vendons, ne partageons ni ne transmettons vos données personnelles à des tiers.
            </p>
          </section>

          <section>
            <h3 className="text-xl font-bold text-[#f4ede0] mb-3">4. Stockage et sécurité</h3>
            <p>
              <strong className="text-white">Sans compte</strong>, votre liste d’artistes reste dans votre navigateur : elle
              n’est ni synchronisée entre vos appareils, ni accessible par nous. Elle est effacée si vous videz les données
              du site dans votre navigateur.
            </p>
            <p className="mt-3">
              <strong className="text-white">Avec Spotify</strong>, vos données sont stockées dans une base de données sécurisée sur nos serveurs. Les tokens d’accès Spotify
              sont stockés dans des cookies <code className="bg-white/10 px-1 rounded text-sm">httpOnly</code> et ne sont
              jamais accessibles depuis le navigateur. Nous prenons toutes les précautions raisonnables pour protéger vos données.
            </p>
            <p className="mt-3">
              <strong className="text-white">Sauvegardes.</strong> Une copie chiffrée de la base de données est conservée
              chaque nuit chez Cloudflare R2 (Europe de l’Ouest) pendant 5 semaines au maximum. Les données supprimées
              disparaissent donc des sauvegardes dans ce délai.
            </p>
          </section>

          <section>
            <h3 className="text-xl font-bold text-[#f4ede0] mb-3">5. Services tiers</h3>
            <p>
              Sillon utilise l’<strong className="text-white">API Spotify</strong> pour récupérer les artistes et leurs
              sorties musicales. Votre utilisation de Sillon est également soumise à la{" "}
              <a
                href="https://www.spotify.com/fr/legal/privacy-policy/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#f4ede0] hover:text-[#d9d1c3] underline"
              >
                politique de confidentialité de Spotify
              </a>.
            </p>
            <p className="mt-3">
              Les e-mails (récap hebdomadaire des utilisateurs sans compte comme des utilisateurs Spotify) sont envoyés par{" "}
              <strong className="text-white">Resend</strong>, soumis à sa{" "}
              <a
                href="https://resend.com/legal/privacy-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#f4ede0] hover:text-[#d9d1c3] underline"
              >
                politique de confidentialité
              </a>.
            </p>
            <p className="mt-3">
              Une sauvegarde chiffrée de la base de données est stockée chez{" "}
              <strong className="text-white">Cloudflare R2</strong> (Europe de l’Ouest) et conservée jusqu’à 5 semaines.
            </p>
          </section>

          <section>
            <h3 className="text-xl font-bold text-[#f4ede0] mb-3">6. Vos droits</h3>
            <p className="mb-3">Vous pouvez à tout moment :</p>
            <ul className="list-disc list-inside space-y-2 pl-2">
              <li><strong className="text-white">Retirer des artistes</strong> de votre liste depuis « Gérer mes artistes », ou l’effacer entièrement en supprimant les données du site dans votre navigateur (utilisation sans compte).</li>
              <li><strong className="text-white">Vous désabonner</strong> des e-mails via le lien de désinscription présent dans chaque e-mail.</li>
              <li><strong className="text-white">Se désabonner du récap</strong> (utilisation sans compte) via le lien présent dans chaque e-mail ou l’interrupteur « Récap du lundi » de l’application.</li>
              <li><strong className="text-white">Désactiver les notifications</strong> directement depuis l’application.</li>
              <li><strong className="text-white">Demander la suppression</strong> de vos données en nous contactant.</li>
              <li><strong className="text-white">Révoquer l’accès</strong> de Sillon à votre compte Spotify depuis les paramètres Spotify → Applications.</li>
            </ul>
          </section>

          <section>
            <h3 className="text-xl font-bold text-[#f4ede0] mb-3">7. Contact</h3>
            <p>
              Pour toute question concernant cette politique ou vos données personnelles, vous pouvez me contacter via{" "}
              <a
                href="https://ewmdev.com"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#f4ede0] hover:text-[#d9d1c3] underline"
              >
                ewmdev.com
              </a>.
            </p>
          </section>

        </div>
      </main>

      <footer className="bg-black/50 py-8 text-center text-gray-400">
        <p className="text-sm">© 2026 Erwan Marega — Sillon. Tous droits réservés.</p>
      </footer>
    </div>
  );
};

export default LegalPage;
