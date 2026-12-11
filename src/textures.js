import * as THREE from 'three/webgpu';

function makeTexture(size, draw, isColor = true) {
    const canvas = document.createElement('canvas');

    canvas.width = size;
    canvas.height = size;

    const ctx = canvas.getContext('2d');

    draw(ctx, size);

    const texture = new THREE.CanvasTexture(canvas);

    texture.colorSpace = isColor
        ? THREE.SRGBColorSpace
        : THREE.NoColorSpace;

    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;

    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;

    return texture;
}

// Metallic spaceship panels
export const hullTexture = makeTexture(512, (ctx, size) => {
    ctx.fillStyle = '#9ba8b5';
    ctx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += 128) {
        for (let x = 0; x < size; x += 128) {
            const shade = 130 + Math.random() * 65;

            ctx.fillStyle = `rgb(${shade},${shade + 8},${shade + 15})`;
            ctx.fillRect(x + 3, y + 3, 122, 122);

            ctx.strokeStyle = '#454f5b';
            ctx.lineWidth = 3;
            ctx.strokeRect(x + 3, y + 3, 122, 122);

            for (const dx of [12, 116]) {
                for (const dy of [12, 116]) {
                    ctx.fillStyle = '#303b48';
                    ctx.beginPath();
                    ctx.arc(x + dx, y + dy, 3, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }
    }

    ctx.fillStyle = '#176ba0';
    ctx.fillRect(220, 0, 72, size);

    ctx.fillStyle = '#65d6ff';
    ctx.fillRect(250, 0, 12, size);
});

// Asteroid surface height data
export const asteroidBump = makeTexture(512, (ctx, size) => {
    const image = ctx.createImageData(size, size);

    for (let i = 0; i < image.data.length; i += 4) {
        const shade = 100 + Math.random() * 100;

        image.data[i] = shade;
        image.data[i + 1] = shade;
        image.data[i + 2] = shade;
        image.data[i + 3] = 255;
    }

    ctx.putImageData(image, 0, 0);

    // Craters
    for (let i = 0; i < 100; i++) {
        const x = Math.random() * size;
        const y = Math.random() * size;
        const r = 5 + Math.random() * 35;

        const gradient = ctx.createRadialGradient(
            x, y, 0, x, y, r
        );

        gradient.addColorStop(0, '#303030');
        gradient.addColorStop(0.65, '#606060');
        gradient.addColorStop(0.85, '#b0b0b0');
        gradient.addColorStop(1, 'rgba(150,150,150,0)');

        ctx.fillStyle = gradient;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
}, false);

// Asteroid colour derived from the crater pattern
export const asteroidTexture = makeTexture(512, (ctx, size) => {
    ctx.drawImage(asteroidBump.image, 0, 0);

    const image = ctx.getImageData(0, 0, size, size);

    for (let i = 0; i < image.data.length; i += 4) {
        const shade = image.data[i];

        image.data[i] = shade * 0.95;
        image.data[i + 1] = shade * 0.82;
        image.data[i + 2] = shade * 0.68;
    }

    ctx.putImageData(image, 0, 0);
});

// Engine emissive texture
export const engineTexture = makeTexture(128, (ctx, size) => {
    ctx.fillStyle = '#001122';
    ctx.fillRect(0, 0, size, size);

    const gradient = ctx.createRadialGradient(
        64, 64, 0, 64, 64, 64
    );

    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(0.3, '#9cffff');
    gradient.addColorStop(0.65, '#0099ff');
    gradient.addColorStop(1, '#000022');

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
});

// Procedural space sky
export const skyTexture = makeTexture(2048, (ctx, size) => {
    ctx.fillStyle = '#020410';
    ctx.fillRect(0, 0, size, size);

    // Nebula clouds
    const nebulaColors = [
        'rgba(35,65,150,0.13)',
        'rgba(100,35,140,0.10)',
        'rgba(25,100,150,0.09)'
    ];

    for (let i = 0; i < 90; i++) {
        const x = Math.random() * size;
        const y = size * 0.5 +
            (Math.random() - 0.5) * size * 0.5;

        const radius = 80 + Math.random() * 300;

        const gradient = ctx.createRadialGradient(
            x, y, 0, x, y, radius
        );

        gradient.addColorStop(
            0,
            nebulaColors[i % nebulaColors.length]
        );

        gradient.addColorStop(1, 'rgba(0,0,0,0)');

        ctx.fillStyle = gradient;

        ctx.fillRect(
            x - radius,
            y - radius,
            radius * 2,
            radius * 2
        );
    }

    // Stars
    for (let i = 0; i < 6500; i++) {
        const x = Math.random() * size;
        const y = Math.random() * size;

        const radius = 0.4 + Math.random() * 1.1;
        const brightness = 0.25 + Math.random() * 0.75;

        ctx.fillStyle =
            `rgba(220,235,255,${brightness})`;

        ctx.beginPath();
        ctx.ellipse(x, y, radius * 0.5, radius, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    // Brighter stars
    for (let i = 0; i < 65; i++) {
        const x = Math.random() * size;
        const y = Math.random() * size;

        const gradient = ctx.createRadialGradient(
            x, y, 0, x, y, 7
        );

        gradient.addColorStop(0, '#ffffff');
        gradient.addColorStop(
            0.2, 'rgba(150,190,255,0.7)'
        );

        gradient.addColorStop(1, 'rgba(0,0,0,0)');

        ctx.fillStyle = gradient;
        ctx.fillRect(x - 7, y - 7, 14, 14);
    }
});

skyTexture.wrapT = THREE.ClampToEdgeWrapping;