document.addEventListener('DOMContentLoaded', () => {
    // 0. Trigger page fade-in on load
    document.body.classList.add('page-loaded');

    // Check if user is on a mobile device (touch-enabled)
    const isMobile = window.matchMedia("(max-width: 768px)").matches || 
                     ('ontouchstart' in window) || 
                     (navigator.maxTouchPoints > 0);

    // 1. Custom Cursor & Spotlight coordinates Functionality (Hidden on mobile)
    const cursor = document.getElementById('customCursor');
    const cursorDot = document.getElementById('customCursorDot');
    
    let cursorX = 0, cursorY = 0;
    let targetX = 0, targetY = 0;
    let mouse = { x: null, y: null };
    const speed = 0.12; // Lerp factor for smooth cursor trailing

    if (!isMobile && cursor && cursorDot) {
        document.addEventListener('mousemove', (e) => {
            targetX = e.clientX;
            targetY = e.clientY;
            mouse.x = e.clientX;
            mouse.y = e.clientY;
            
            // Immediate response for the central dot
            cursorDot.style.left = `${targetX}px`;
            cursorDot.style.top = `${targetY}px`;
            
            // Update spotlight variables for cursor-following illumination
            document.documentElement.style.setProperty('--spotlight-x', `${targetX}px`);
            document.documentElement.style.setProperty('--spotlight-y', `${targetY}px`);
        });

        // Lerp loop for the cursor outer ring
        function animateCursor() {
            cursorX += (targetX - cursorX) * speed;
            cursorY += (targetY - cursorY) * speed;
            cursor.style.left = `${cursorX}px`;
            cursor.style.top = `${cursorY}px`;
            requestAnimationFrame(animateCursor);
        }
        animateCursor();

        // Mouse hover states over links/buttons
        const interactiveElements = document.querySelectorAll('a, button, .btn, .magnet-target, .hamburger');
        interactiveElements.forEach(el => {
            el.addEventListener('mouseenter', () => {
                cursor.classList.add('hovered');
            });
            el.addEventListener('mouseleave', () => {
                cursor.classList.remove('hovered');
            });
        });
        
        document.addEventListener('mouseleave', () => {
            mouse.x = null;
            mouse.y = null;
        });
    } else {
        // Fallback or mousemove listener for touch devices (without cursor ring)
        document.addEventListener('mousemove', (e) => {
            mouse.x = e.clientX;
            mouse.y = e.clientY;
            document.documentElement.style.setProperty('--spotlight-x', `${e.clientX}px`);
            document.documentElement.style.setProperty('--spotlight-y', `${e.clientY}px`);
        });
        document.addEventListener('mouseleave', () => {
            mouse.x = null;
            mouse.y = null;
        });
    }

    // 2. Procedural Aurora Mesh Background using WebGL Shaders
    const webglCanvas = document.getElementById('webglCanvas');
    const gl = webglCanvas.getContext('webgl');
    
    // WebGL Shader programs
    const vsSource = `
        attribute vec2 position;
        void main() {
            gl_Position = vec4(position, 0.0, 1.0);
        }
    `;
    
    const fsSource = `
        precision mediump float;
        uniform vec2 u_resolution;
        uniform float u_time;
        uniform vec2 u_mouse;

        float hash(vec2 p) {
            p = fract(p * vec2(123.34, 456.21));
            p += dot(p, p + 45.32);
            return fract(p.x * p.y);
        }

        float noise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            float a = hash(i);
            float b = hash(i + vec2(1.0, 0.0));
            float c = hash(i + vec2(0.0, 1.0));
            float d = hash(i + vec2(1.0, 1.0));
            return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm(vec2 p) {
            float v = 0.0;
            float a = 0.5;
            vec2 shift = vec2(100.0);
            mat2 rot = mat2(cos(0.5), sin(0.5), -sin(0.5), cos(0.5));
            for (int i = 0; i < 4; ++i) {
                v += a * noise(p);
                p = rot * p * 2.0 + shift;
                a *= 0.5;
            }
            return v;
        }

        void main() {
            vec2 uv = gl_FragCoord.xy / u_resolution.xy;
            vec2 p = (gl_FragCoord.xy * 2.0 - u_resolution.xy) / min(u_resolution.x, u_resolution.y);
            
            float t = u_time * 0.04;
            
            // Aurora reacts softly to cursor movement
            vec2 m = u_mouse / u_resolution.xy;
            p.x += (m.x - 0.5) * 0.25;
            p.y += (m.y - 0.5) * 0.15;

            vec2 uvNoise = p * 1.2;
            uvNoise.x += fbm(uvNoise + t) * 0.4;
            
            float wave1 = sin(p.x * 1.5 + fbm(uvNoise * 0.6 + vec2(t, -t)) * 3.5) * 0.35;
            float wave2 = cos(p.x * 1.2 - fbm(uvNoise * 0.5 + vec2(-t, t)) * 2.5) * 0.25;
            
            float dist1 = abs(p.y - wave1 - 0.05);
            float dist2 = abs(p.y - wave2 + 0.15);
            
            float glow1 = 0.05 / (dist1 + 0.16);
            glow1 = pow(glow1, 2.0) * 1.3;
            
            float glow2 = 0.045 / (dist2 + 0.14);
            glow2 = pow(glow2, 2.0) * 1.1;
            
            // Draw flowing pure-black waveforms by subtracting glows from white
            // High multipliers ensure wave cores reach true black (0,0,0)
            vec3 finalColor = vec3(1.0) - vec3(glow1 * 3.5 + glow2 * 3.0);
            finalColor = clamp(finalColor, 0.0, 1.0);
            
            float fade = smoothstep(0.0, 0.35, uv.y) * smoothstep(1.0, 0.55, uv.y);
            
            // Interpolate between pure white and black waves using the vertical fade mask
            gl_FragColor = vec4(mix(vec3(1.0), finalColor, fade), 1.0);
        }
    `;

    function createShader(gl, type, source) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            console.error("WebGL shader compile error:", gl.getShaderInfoLog(shader));
            gl.deleteShader(shader);
            return null;
        }
        return shader;
    }

    function createProgram(gl, vsSource, fsSource) {
        const vs = createShader(gl, gl.VERTEX_SHADER, vsSource);
        const fs = createShader(gl, gl.FRAGMENT_SHADER, fsSource);
        if (!vs || !fs) return null;
        const program = gl.createProgram();
        gl.attachShader(program, vs);
        gl.attachShader(program, fs);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            console.error("WebGL program link error:", gl.getProgramInfoLog(program));
            return null;
        }
        return program;
    }

    let program = null;
    let positionLocation = -1;
    let resolutionLocation = null;
    let timeLocation = null;
    let mouseLocation = null;
    let positionBuffer = null;

    if (gl) {
        program = createProgram(gl, vsSource, fsSource);
        if (program) {
            positionLocation = gl.getAttribLocation(program, "position");
            resolutionLocation = gl.getUniformLocation(program, "u_resolution");
            timeLocation = gl.getUniformLocation(program, "u_time");
            mouseLocation = gl.getUniformLocation(program, "u_mouse");

            positionBuffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
            const vertices = new Float32Array([
                -1, -1,
                 1, -1,
                -1,  1,
                -1,  1,
                 1, -1,
                 1,  1,
            ]);
            gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
        }
    }

    function resizeWebGL() {
        if (!gl) return;
        webglCanvas.width = window.innerWidth * 0.75;
        webglCanvas.height = window.innerHeight * 0.75;
        gl.viewport(0, 0, webglCanvas.width, webglCanvas.height);
    }

    // 3. Flow-field Particles (on neuralCanvas)
    const particleCanvas = document.getElementById('neuralCanvas');
    const pCtx = particleCanvas.getContext('2d');
    
    let particles = [];
    const maxParticles = isMobile ? 35 : 100;
    
    class Particle {
        constructor() {
            this.reset();
            this.x = Math.random() * particleCanvas.width;
            this.y = Math.random() * particleCanvas.height;
        }
        
        reset() {
            this.x = Math.random() * particleCanvas.width;
            this.y = Math.random() * particleCanvas.height;
            this.size = Math.random() * 1.5 + 0.6;
            this.speed = Math.random() * 0.35 + 0.1;
            this.alpha = Math.random() * 0.22 + 0.08;
            this.vx = 0;
            this.vy = 0;
            this.life = Math.random() * 300 + 100;
            this.color = Math.random() > 0.5 ? 'rgba(9, 9, 11, ' : 'rgba(39, 39, 42, ';
        }
        
        update(time, mouseX, mouseY) {
            // Flow field calculation using sine/cosine equations
            const angle = Math.sin(this.x * 0.002 + time * 0.015) * Math.cos(this.y * 0.002 - time * 0.015) * Math.PI * 2;
            
            // Add acceleration from flow field
            const ax = Math.cos(angle) * 0.015;
            const ay = Math.sin(angle) * 0.015;
            
            this.vx += ax;
            this.vy += ay;
            
            // Gentle mouse interaction (repulsion)
            if (mouseX !== null && mouseY !== null) {
                const dx = this.x - mouseX;
                const dy = this.y - mouseY;
                const dist = Math.hypot(dx, dy);
                if (dist < 160) {
                    const force = (160 - dist) / 160;
                    this.vx += (dx / dist) * force * 0.12;
                    this.vy += (dy / dist) * force * 0.12;
                }
            }
            
            // Limit speed
            const speedLimit = this.speed + 0.6;
            const currentSpeed = Math.hypot(this.vx, this.vy);
            if (currentSpeed > speedLimit) {
                this.vx = (this.vx / currentSpeed) * speedLimit;
                this.vy = (this.vy / currentSpeed) * speedLimit;
            }
            
            this.x += this.vx;
            this.y += this.vy;
            
            this.life--;
            if (this.x < -10 || this.x > particleCanvas.width + 10 || 
                this.y < -10 || this.y > particleCanvas.height + 10 || 
                this.life <= 0) {
                this.reset();
            }
        }
        
        draw() {
            pCtx.beginPath();
            pCtx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
            pCtx.fillStyle = this.color + this.alpha + ')';
            pCtx.shadowBlur = 3;
            pCtx.shadowColor = 'rgba(9, 9, 11, 0.4)';
            pCtx.fill();
            pCtx.shadowBlur = 0; // reset
        }
    }
    
    function resizeParticles() {
        particleCanvas.width = window.innerWidth;
        particleCanvas.height = window.innerHeight;
        particles = [];
        for (let i = 0; i < maxParticles; i++) {
            particles.push(new Particle());
        }
    }

    function resizeAll() {
        resizeWebGL();
        resizeParticles();
    }

    // Unified Animation Render Loop
    let startTime = Date.now();
    let scrollPercent = 0;

    function animate() {
        const time = (Date.now() - startTime) * 0.001;
        
        // 1. Render WebGL Aurora
        if (gl && program) {
            gl.useProgram(program);
            gl.uniform2f(resolutionLocation, webglCanvas.width, webglCanvas.height);
            gl.uniform1f(timeLocation, time);
            gl.uniform2f(mouseLocation, mouse.x || window.innerWidth / 2, mouse.y || window.innerHeight / 2);
            
            gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
            gl.enableVertexAttribArray(positionLocation);
            gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);
            
            gl.drawArrays(gl.TRIANGLES, 0, 6);
        }
        
        // 2. Render Flow-field particles
        pCtx.clearRect(0, 0, particleCanvas.width, particleCanvas.height);
        particles.forEach(p => {
            p.update(time, mouse.x, mouse.y);
            p.draw();
        });
        
        requestAnimationFrame(animate);
    }

    window.addEventListener('resize', resizeAll);
    resizeAll();
    animate();

    // 3. Royal Enfield Inspired Horizontal Scroll for Projects (Destructive to standard scroll layout on mobile)
    const projectsSection = document.querySelector('.projects-horizontal-section');
    const projectsStickyContainer = document.querySelector('.projects-sticky-container');
    const projectsTrack = document.querySelector('.projects-horizontal-track');
    const arrowIndicator = document.querySelector('.scroll-arrow-indicator');

    function handleHorizontalScroll() {
        if (isMobile || !projectsSection || !projectsTrack) return;

        const sectionTop = projectsSection.offsetTop;
        const sectionHeight = projectsSection.offsetHeight;
        const windowHeight = window.innerHeight;
        const currentScroll = window.scrollY;

        // Calculate translation range
        const trackWidth = projectsTrack.scrollWidth;
        const totalHorizontalTranslation = trackWidth - window.innerWidth;

        if (currentScroll >= sectionTop && currentScroll <= (sectionTop + sectionHeight - windowHeight)) {
            // Fraction scrolled within the sticky section
            const scrolledFraction = (currentScroll - sectionTop) / (sectionHeight - windowHeight);
            
            // Translate track horizontally
            projectsTrack.style.transform = `translateX(-${scrolledFraction * totalHorizontalTranslation}px)`;
            
            // Rotate scroll tip arrow
            if (arrowIndicator) {
                arrowIndicator.style.transform = `rotate(${scrolledFraction * 270}deg)`;
            }
        } else if (currentScroll < sectionTop) {
            projectsTrack.style.transform = 'translateX(0px)';
            if (arrowIndicator) arrowIndicator.style.transform = 'rotate(0deg)';
        } else if (currentScroll > (sectionTop + sectionHeight - windowHeight)) {
            projectsTrack.style.transform = `translateX(-${totalHorizontalTranslation}px)`;
            if (arrowIndicator) arrowIndicator.style.transform = 'rotate(270deg)';
        }
    }

    // Run scrolling calculations
    window.addEventListener('scroll', () => {
        const scrollTop = window.scrollY;
        const docHeight = document.documentElement.scrollHeight - window.innerHeight;
        scrollPercent = docHeight > 0 ? scrollTop / docHeight : 0;
        
        // Scroll Progress
        const scrollProgress = document.getElementById('scrollProgress');
        if (scrollProgress) {
            scrollProgress.style.width = `${scrollPercent * 100}%`;
        }

        // Header Scrolling active check
        const navbar = document.getElementById('navbar');
        if (scrollTop > 50) {
            navbar.classList.add('scrolled');
        } else {
            navbar.classList.remove('scrolled');
        }

        // Selective Parallax for Background / Profile Card
        const heroVisual = document.querySelector('.parallax-visual');
        const profileWrapper = document.querySelector('.profile-photo-wrapper');
        if (heroVisual && profileWrapper && !isMobile) {
            heroVisual.style.transform = `translateY(${scrollTop * 0.12}px)`;
            profileWrapper.style.transform = `rotate(${-scrollTop * 0.015}deg) translateY(${scrollTop * 0.05}px)`;
        }

        handleHorizontalScroll();
        highlightNavLinks();
    });

    // 4. Custom Intersection Observer for Revealing Content (Scale, Fade & Title slide up)
    const revealOptions = {
        threshold: 0.12,
        rootMargin: '0px 0px -40px 0px'
    };

    const revealObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('revealed');
            }
        });
    }, revealOptions);

    document.querySelectorAll('.trigger-reveal, .hero-content, .hero-visual').forEach(el => {
        revealObserver.observe(el);
    });

    // Animate hero immediately
    setTimeout(() => {
        document.querySelector('.hero-content')?.classList.add('revealed');
        document.querySelector('.hero-visual')?.classList.add('revealed');
    }, 120);

    // 5. Magnetic Hover Effect (Enfield / Apple style)
    if (!isMobile) {
        const magnetTargets = document.querySelectorAll('.magnet-target');
        
        magnetTargets.forEach(target => {
            target.addEventListener('mousemove', (e) => {
                const rect = target.getBoundingClientRect();
                const x = e.clientX - rect.left - rect.width / 2;
                const y = e.clientY - rect.top - rect.height / 2;
                
                // Pull elements slightly towards cursor coordinates
                target.style.transform = `translate(${x * 0.35}px, ${y * 0.35}px)`;
            });
            
            target.addEventListener('mouseleave', () => {
                target.style.transform = 'translate(0px, 0px)';
            });
        });
    }

    // 6. Tilt Effect & Proximity Spotlight for Cards
    if (!isMobile) {
        const tiltCards = document.querySelectorAll('.hover-tilt');
        
        tiltCards.forEach(card => {
            card.addEventListener('mousemove', (e) => {
                const rect = card.getBoundingClientRect();
                const x = e.clientX - rect.left;
                const y = e.clientY - rect.top;
                
                // Track relative cursor coordinates for glass card spotlight highlight
                card.style.setProperty('--mouse-x', `${x}px`);
                card.style.setProperty('--mouse-y', `${y}px`);
                
                const isStaticSection = card.closest('#about, #projects, #experience, #achievements');
                if (!isStaticSection) {
                    const centerX = rect.width / 2;
                    const centerY = rect.height / 2;
                    
                    const rotateX = ((y - centerY) / centerY) * -6; // max 6deg
                    const rotateY = ((x - centerX) / centerX) * 6;  // max 6deg
                    
                    card.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
                }
            });
            
            card.addEventListener('mouseleave', () => {
                card.style.transform = '';
                card.style.removeProperty('--mouse-x');
                card.style.removeProperty('--mouse-y');
            });
        });
    }

    // 7. Mobile Navigation Toggle
    const hamburger = document.getElementById('hamburgerMenu');
    const navMenu = document.querySelector('.nav-menu');
    const navLinks = document.querySelectorAll('.nav-link');

    if (hamburger && navMenu) {
        hamburger.addEventListener('click', () => {
            hamburger.classList.toggle('active');
            navMenu.classList.toggle('active');
            document.body.classList.toggle('no-scroll');
        });

        navLinks.forEach(link => {
            link.addEventListener('click', () => {
                hamburger.classList.remove('active');
                navMenu.classList.remove('active');
                document.body.classList.remove('no-scroll');
            });
        });
    }

    // 8. Navbar Active Highlighter
    const sections = document.querySelectorAll('section[id]');
    
    function highlightNavLinks() {
        const scrollY = window.pageYOffset;
        
        sections.forEach(section => {
            const sectionHeight = section.offsetHeight;
            const sectionTop = section.offsetTop - 150;
            const sectionId = section.getAttribute('id');
            const navLink = document.querySelector(`.nav-link[href*=${sectionId}]`);
            
            if (navLink) {
                if (scrollY > sectionTop && scrollY <= sectionTop + sectionHeight) {
                    navLink.classList.add('active');
                } else {
                    navLink.classList.remove('active');
                }
            }
        });
    }
});
