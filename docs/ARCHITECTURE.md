# Architecture

Pour savoir où changer quoi. Les règles de rangement sont dans `RANGEMENT.md`, l'histoire et les mesures dans `MEMOIRE.md`.

## Principe

Des briques en JavaScript simple, sans compilation. Chacune pose un nom global (`Combat`, `Etalon`...) et la page les charge dans l'ordre par des balises `<script>`.

| qui | fichiers | a le droit de |
|---|---|---|
| **pages** | `site/pages/` : `app.js` (analyse, séance), `arene.js` (combat) | tout relier : caméra, écran, son, horloge |
| **écran** | `site/rendu/` : `dessins.js`, `viewer.js`, `ring.js` et ses morceaux, `reprise.js`, `double.js` | dessiner ce qu'on lui donne |
| **caméra** | `site/camera/` : `image.js`, `lecture.js` ; `site/lecteur.js` | lire l'image, rien décider |
| **décision** | `site/lib/`, par thème : `reseau`, `lecture`, `jeu`, `coach`, `commun` | calculer. Ni écran, ni caméra, ni horloge : le temps est donné en argument |
| **réglages** | `lib/reglages/reglages.js`, `lib/reglages/reglages_coach.js` | contenir des nombres, rien d'autre |

Une page appelle les briques ; une brique n'appelle jamais une page. Une brique peut utiliser une autre brique de `lib/`.
Exceptions dans `lib/` : `page.js`, `model.js`, `isole.js`, `voice.js`, `bruits.js` et `sound.js` parlent au navigateur (mémoire, téléchargement, son).

## Mode combat, dans l'ordre

```
caméra -> lecture.js -> lecteur.js (à part)    points du corps
       -> joueur.js + gestes.js                coups et mouvements de la personne
       -> combat.js                            le combat : positions, coups, vie
            adversaire.js (que fait l'autre)   souffle.js (endurance)
            cible.js (où le coup touche)
            prises.js (gestes réels)           squelette.js (os)   contacts.js (gants, bras)
       -> meneur.js                            que dire, que montrer, qui gagne
            commentaire.js (coach)             etalon.js (étalonnage)
            conseil.js (compte le combat, choisit l'adversaire conseillé)
            sparring.js (séance guidée) + session.js (séries)
       -> ring.js                              l'image
            nuances.js (carte graphique)       gouttes.js   public.js
            allee.js (tunnel, fumée, faisceaux)  peignoir.js
            gants.js   chaussures.js   combat/corps.json (corps, short, pantalon, tee-shirt ; refait par outils/combat/corps.py)
arbitre.js : quand commencer, attendre, finir  cadre.js : place de la caméra
entree.js : arrivée de l'adversaire, avant le combat
appuis.js : pieds plantés, bassin, flexion du buste ; les coups partent du pied (`drive` dans combat.js)
esquives.js : vraies esquives de l'adversaire, prises dans clips.bin
suivi.js : mouvement continu entre deux lectures de la caméra
ralenti.js + reprise.js : K.-O. revu           bruits.js : sons   voice.js : voix
tenue.js : couleurs                            carnet.js : enregistrement
posture.js : baissé, penché ou plus loin (pour joueur.js)
cadrage.js : pieds dans l'image, téléphone à incliner, trop sombre (combat et séance)
```

## Séance et analyse

- Séance : `joueur.js` et le réseau des gestes voient un coup partir, `eye.js` le mesure (et travaille seul si le réseau manque), `session.js` décide et choisit les phrases, `voice.js` parle, `dessins.js` montre, `app.js` relie. `lecons.js` : apprendre un style, ce que demande chaque leçon et si elle est réussie ; `session.js` la joue, la dernière se fait dans le ring (`Meneur.Sparring`, `combat.html?lecon=style`). `tournage.js` : filmer des gestes dictés.
- Analyse d'une vidéo : `model.js` et `pipeline.js`, puis `solve.js` (3D), `boxing.js` ou `run.js` (coups, foulées), `ecart.js` (la boule ne traverse pas le corps), `presence.js` (quand la personne sort de l'image), `viewer.js` (résultat). `viewer.js` est recopié tel quel par `outils/calibrer.js` : il garde ses propres petites fonctions.

## Outils communs, à prendre au lieu de recopier

| besoin | où |
|---|---|
| vecteurs, matrices, médiane, bornes (`clamp`), départ doux (`ease`), angle (`wrap`) | `lib/commun/m3.js` |
| rotations | `lib/commun/quat.js` |
| profil : ce qui est valable, mesures, fichier à garder et à relire | `lib/commun/profil.js` |
| éléments de la page (`$`, `put`), mémoire du téléphone (`Store`) | `lib/commun/page.js` |
| demander la caméra, filmer, garder l'écran allumé, remettre un fichier | `image.js` |

`npm test` refuse une copie de ces fonctions.

## Où sont les réglages

- Combat : `site/lib/reglages/reglages.js`. Séance : `site/lib/reglages/reglages_coach.js`. Chaque valeur est expliquée sur sa ligne, avec son unité.
- Les briques lisent sous le même nom : chercher `LUNGE` montre la valeur et son emploi.
- Restent dans leur brique : l'anatomie, les seuils de la reconstruction 3D (`solve.js`, `boxing.js`, `run.js`) et les durées liées à une phrase (`session.js`).
- Les phrases sont à côté de ce qui les dit : `commentaire.js` (combat), `arbitre.js` (placement), `etalon.js`, `session.js`, `meneur.js` (mots à l'écran, bilan).

## Ajouter...

**un style de coach**
1. Dans `reglages_coach.js`, `styles` : copier `distance`, changer la clé et les valeurs. Le menu se remplit seul.
2. Une garde à lui : bloc `garde` (copier `contre`), limites mesurées sur un film, modèle dans `outils/garde.js`.
3. Enregistrer les phrases et séries nouvelles (`README.md`).

**les leçons d'un style**
1. Dans `reglages_coach.js`, `lecons.styles` : copier `distance`. Cinq leçons : garde, déplacements, coups, enchaînements, ring.
2. Un coup à montrer de plus : une ligne dans `LIST` de `outils/coups.js`, puis le relancer.
3. L'écran ne montre que le premier style (`LEARN` dans `app.js`) : y ajouter le choix dès qu'il y en a deux.
4. Enregistrer les phrases. `npm test` joue chaque leçon avec de bons et de mauvais boxeurs simulés.

**un style d'adversaire**
1. Dans `reglages.js`, `styles` : copier `complet`, changer la clé, `name`, `say`, `tip`, puis les valeurs. Le menu se remplit seul. Pour qu'il soit conseillé : `conseil.THEMES` ou `conseil.COACH`, et sa consigne dans `conseil.ORDERS` (à enregistrer).
2. `node outils/combat/niveaux.js 8 sa_cle` : il doit rester battable en Facile. Puis `npm test`.

**un niveau**
1. Une ligne de plus dans `niveaux`, de la plus facile à la plus dure.
2. Une ligne `<option value="4">` dans le menu `lv` de `combat.html`. `ecran.ARROWS` dit jusqu'à quel niveau la flèche d'esquive se voit.
3. `node outils/combat/niveaux.js 8`, puis `npm test`.

**une phrase du coach pendant le combat**
1. La phrase dans `SAY` de `commentaire.js`. Sous une clé qui existe, c'est fini : elle alterne avec les autres.
2. Sous une nouvelle clé : un conseil s'ajoute dans `advice()` avec sa condition, à son rang d'utilité ; une félicitation s'ajoute dans `saw()`.
3. L'enregistrer : voir « Ajouter une phrase au coach » dans le `README.md`. `npm test` échoue tant qu'elle ne l'est pas.

**un son**
1. Le fichier `nom0.mp3` dans `site/combat/` (plusieurs : `nom0`, `nom1`, tirés au sort), libre de droits.
2. L'ajouter à `NAMES` dans `arene.js`, puis `son.play('nom', volume)`. Le volume va dans `sons` de `reglages.js`.

**un mode dans le ring**
1. Un meneur dans `lib/jeu/meneur.js` (ou un fichier à part ajouté à `combat.html`), qui répond comme `Match` et `Calibrage` : le début du fichier décrit chaque champ.
2. Un bouton dans `combat.html`, et dans `arene.js` : `$('bouton').onclick = () => start(MonMeneur)`.
3. Ses réglages dans un nouveau thème de `reglages.js`. Son essai dans `tests/test_briques.js`, sans navigateur.
4. `C.strikeNow(1, 'tete', { kind: 'd', hand: 0 })` fait partir un coup précis de l'autre (`d` direct, `c` crochet, `u` uppercut ; 0 gauche, 1 droite).

Exemple complet : `Meneur.Sparring`. La brique `sparring.js` décide de la consigne et juge ce qui suit ; le meneur la montre dans le ring et laisse la place à `Match` pendant l'échange libre. Il a sa propre horloge (`left`), ses repos (`resting` : la personne peut sortir de l'image) et des coups légers (`blows`).

**une brique**
1. `site/lib/<thème>/nom.js`, sur le modèle d'une petite (`cadre.js`) : commentaire de tête qui dit ce qui entre et ce qui sort, `require` de ses besoins pour les essais.
2. L'ajouter à la page, après ses besoins, et à `importScripts` de `lecteur.js` si la lecture s'en sert. `npm test` contrôle l'ordre.

### Une façon de frapper que le réseau lit mal

1. Dans `outils/apprentissage/gestes/simuler.js` : le geste dans `COUPS`, son type dans `NAME`, sa fréquence dans `MV`. Son nom clair dans `WAY` de `labo.js`.
2. Exemples, par morceaux lancés ensemble : `node outils/apprentissage/gestes/simuler.js site/model/z0.wasm dossier 10000 10220`, puis 10220 10440... (20 morceaux).
3. `python outils/apprentissage/gestes/apprendre.py dossier site/combat/coups.json` (torch). Avec de vrais coups relevés à l'œil, qui pèsent plus : `... coups.json 12000 3 dossier_vrais film_examen 200` ; le film d'examen n'est pas appris, on juge dessus. Les vrais coups : un relevé à côté des carnets (`releve.js` dit sa forme), puis `node outils/apprentissage/gestes/vrais.js releve.json dossier_vrais` ; `juger.js releve.json poids.json` compare le réseau et les règles du coach au relevé. Les vrais coups restent dans `local/` (personnels).
4. Examen dans le labo : il compare au réseau d'avant. Puis `npm test`.

## Vérifier

| quand | commande |
|---|---|
| toujours | `npm test` |
| `eye.js`, `boxing.js`, `session.js` changent | `npm run mesures` |
| lecture des coups | page `outils/apprentissage/gestes/labo.html` ou `node outils/apprentissage/gestes/examen.js 100`, `node tests/essai_labo.js` |
| équilibre du combat | `node outils/combat/niveaux.js 8` |
| une page change | `npm run essai`, `node tests/essai_etalon.js`, `node tests/essai_sparring.js`, `node tests/essai_profil.js`, `node tests/essai_tournage.js coups` puis `esquives`, l'un après l'autre |
| mise en forme | `npx prettier --write fichier.js` (réglé dans `package.json`, rien à installer pour l'app) |

Un essai qui modifie un fichier servi (`change` de `serveur.js`) échoue s'il ne trouve plus le texte à changer.

**les menus**
- `site/menu.css` : couleurs, titres, photo, cartes, pour les deux pages. Il passe après le `<style>` de la page.
- `<select data-choice="3">` : `site/pages/menu.js` en fait des boutons sur 3 colonnes. Le `<select>` garde la valeur, le reste du code n'y voit rien.
- `--c` n'est redéfini que dans les menus : ailleurs, il désigne la main gauche.
