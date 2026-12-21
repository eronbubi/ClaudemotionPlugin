/* The figures of the example film. Read it for the technique; every film gets its own cast. */
(function () {
  const A = CM.anime;
  const mio = A.character({
    name: 'Mio', build: 'slim', seed: 2, skin: '#FFE1D0',
    eyes: { color: '#3E8FB0', shape: 'round', lash: 1 },
    hair: { color: '#5B3A4A', style: 'long', fringe: 'swept', side: 'long', ahoge: true, length: 330 },
    outfit: { top: 'blazer', color: '#34406A', trim: '#D0505C', tie: 'ribbon', bottom: 'skirt', bottomColor: '#3E4C78' },
  });
  const ren = A.character({
    name: 'Ren', build: 'male', seed: 5, skin: '#F6D3BC', face: { jaw: 1.06, eye: 0.92, chin: 1.03 },
    eyes: { color: '#D98A2B', shape: 'sharp', lash: 0 },
    hair: { color: '#2E6A72', style: 'spiky', fringe: 'wild', side: 'none', shine: 0.2, lean: 14 },
    outfit: { top: 'coat', color: '#3B3348', trim: '#D9A441', bottom: 'pants', bottomColor: '#2B2836', boots: true, shoes: '#2A2230', scarf: '#E0A83A', glove: '#2A2230', coatLength: 380 },
  });
  window.CAST = { mio, ren };
})();
