// Ponte entre o Phaser (carregado no index.html como variável global window.Phaser)
// e os módulos ES do jogo, que usam "import Phaser from './phaser.js'".
export default window.Phaser;