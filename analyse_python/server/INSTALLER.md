# Boxe 3D depuis le téléphone

Le calcul tourne sur un ordinateur ; le téléphone sert à filmer, à envoyer et à regarder.

## Sur un PC avec carte NVIDIA (Windows ou Linux)

1. Installer Docker Desktop (sous Windows, garder l'option WSL 2) et un pilote NVIDIA à jour.
2. Ouvrir un terminal dans le dossier `boxe-3d`, puis construire (une fois, plusieurs Go à télécharger) :

       docker build -f server/Dockerfile -t boxe3d .

3. Trouver l'adresse du PC (`ipconfig` sous Windows, ligne « Adresse IPv4 »), puis lancer :

       docker run --gpus all -p 8000:8000 -v boxe3d:/data -e BOXE_URL=http://ADRESSE-DU-PC:8000 boxe3d

4. Le terminal affiche un lien et un QR code. Le scanner avec le téléphone, sur le même Wi-Fi.
   Dans Safari : Partager puis « Sur l'écran d'accueil » pour en faire une icône.

Sans carte graphique, retirer `--gpus all` : ça marche aussi, en 5 minutes environ pour 5 s de vidéo.

## Hors de la maison

Ne pas ouvrir le port sur Internet. Installer Tailscale (réseau privé) sur le PC et le téléphone, puis relancer avec
`BOXE_URL=http://ADRESSE-TAILSCALE:8000`.

## Sur une carte louée

La même image Docker se lance chez un hébergeur de cartes graphiques. Les vidéos passent alors par ce service : utiliser une adresse en https
et arrêter la machine après usage, car elle est facturée tant qu'elle tourne.

## À savoir

- La clé du lien protège l'accès : ne pas la partager. Les vidéos sont effacées au bout de 30 jours (`BOXE_KEEP_DAYS`), ou tout de suite depuis la page.
- Le modèle NLF est réservé à un usage non commercial.
- Testé : page et serveur sur processeur. Pas encore testé : carte NVIDIA, construction de l'image Docker, iPhone réel.
