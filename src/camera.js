import * as THREE from 'three/webgpu';

// Cubic Bezier evaluation using Bernstein polynomials
export function cubicBezier(p0, p1, p2, p3, t) {
    const u = 1 - t;

    return new THREE.Vector3()
        .addScaledVector(p0, u * u * u)
        .addScaledVector(p1, 3 * u * u * t)
        .addScaledVector(p2, 3 * u * t * t)
        .addScaledVector(p3, t * t * t);
}

// First derivative of a cubic Bezier curve
function bezierVelocity(curve, t) {
    const [p0, p1, p2, p3] = curve.points;
    const u = 1 - t;

    return new THREE.Vector3()
        .addScaledVector(
            p1.clone().sub(p0), 3 * u * u
        )
        .addScaledVector(
            p2.clone().sub(p1), 6 * u * t
        )
        .addScaledVector(
            p3.clone().sub(p2), 3 * t * t
        )
        .divideScalar(curve.duration);
}

// Construct a curve with continuous velocity
function makeCurve(start, end, velocity, duration) {
    return {
        points: [
            start.clone(),

            start.clone().addScaledVector(
                velocity, duration / 3
            ),

            end.clone(),
            end.clone()
        ],

        duration,
        elapsed: 0
    };
}

function advanceCurve(curve, dt) {
    curve.elapsed = Math.min(
        curve.elapsed + dt,
        curve.duration
    );

    const t = curve.elapsed / curve.duration;

    return cubicBezier(...curve.points, t);
}

export class CameraSystem {
    constructor(camera, ship, keys, canvas) {
        this.camera = camera;
        this.ship = ship;
        this.keys = keys;

        this.view = 'chase';
        this.mode = 'follow';

        this.lookTarget = new THREE.Vector3(0, 0, -20);

        this.positionVelocity = new THREE.Vector3();
        this.targetVelocity = new THREE.Vector3();

        this.positionCurve = null;
        this.targetCurve = null;

        this.retargetTimer = 0;
        this.transition = null;
        this.ship.updateWorldMatrix(true, false);
        this.previousShipMatrix = this.ship.matrixWorld.clone();
        this.currentShipMatrix = this.ship.matrixWorld.clone();
        this.frameDt = 0;

        this.yaw = 0;
        this.pitch = 0;
        this.dragging = false;

        canvas.addEventListener('pointerdown', event => {
            if (this.mode !== 'god') return;

            this.dragging = true;
            canvas.setPointerCapture(event.pointerId);
        });

        canvas.addEventListener('pointerup', () => {
            this.dragging = false;
        });

        canvas.addEventListener('pointercancel', () => {
            this.dragging = false;
        });

        canvas.addEventListener('pointermove', event => {
            if (this.mode !== 'god' ||
                !this.dragging) return;

            this.yaw -= event.movementX * 0.003;
            this.pitch -= event.movementY * 0.003;

            this.pitch = THREE.MathUtils.clamp(
                this.pitch,
                -Math.PI / 2 + 0.01,
                Math.PI / 2 - 0.01
            );
        });
    }

    // Desired camera coordinates in the ship's local frame
    getViewOffsets(view = this.view) {
        if (view === 'cockpit') {
            return {
                position: new THREE.Vector3(
                    0, 0.85, -0.85
                ),

                target: new THREE.Vector3(
                    0, 0.85, -40
                )
            };
        }

        return {
            position: new THREE.Vector3(0, 5, 14),
            target: new THREE.Vector3(0, 0, -20)
        };
    }

    toWorld(local) {
        this.ship.updateWorldMatrix(true, false);

        return this.ship.localToWorld(local.clone());
    }

    toLocal(world) {
        this.ship.updateWorldMatrix(true, false);

        return this.ship.worldToLocal(world.clone());
    }

    // Estimate the velocity of a point fixed in the moving ship frame.
    sampleShipFrame(dt) {
        this.ship.updateWorldMatrix(true, false);
        this.previousShipMatrix.copy(this.currentShipMatrix);
        this.currentShipMatrix.copy(this.ship.matrixWorld);
        this.frameDt = dt;
    }

    frameVelocity(localPoint) {
        if (this.frameDt <= 0) return new THREE.Vector3();
        return localPoint.clone().applyMatrix4(this.currentShipMatrix)
            .sub(localPoint.clone().applyMatrix4(this.previousShipMatrix))
            .divideScalar(this.frameDt);
    }

    applyCamera(position, target) {
        this.camera.position.copy(position);
        this.lookTarget.copy(target);

        this.camera.lookAt(this.lookTarget);
    }

    reset() {
        this.view = 'chase';
        this.mode = 'follow';

        this.transition = null;
        this.positionCurve = null;
        this.targetCurve = null;

        this.positionVelocity.set(0, 0, 0);
        this.targetVelocity.set(0, 0, 0);

        this.retargetTimer = 0;
        this.ship.updateWorldMatrix(true, false);
        this.previousShipMatrix.copy(this.ship.matrixWorld);
        this.currentShipMatrix.copy(this.ship.matrixWorld);
        this.frameDt = 0;

        const offsets = this.getViewOffsets();

        this.applyCamera(
            this.toWorld(offsets.position),
            this.toWorld(offsets.target)
        );
    }

    // Piecewise cubic Bezier intro
    startIntro() {
        this.reset();
        this.mode = 'intro';

        this.introTime = 0;
        this.introDuration = 4;

        this.introSegments = [
            [
                new THREE.Vector3(12, 8, -12),
                new THREE.Vector3(16, 9, -5),
                new THREE.Vector3(13, 8, 4),
                new THREE.Vector3(8, 6, 9)
            ],

            [
                new THREE.Vector3(8, 6, 9),
                new THREE.Vector3(3, 4, 14),
                new THREE.Vector3(0, 5, 14),
                new THREE.Vector3(0, 5, 14)
            ]
        ];
    }

    updateIntro(dt) {
        this.introTime += dt;

        const progress = Math.min(
            this.introTime / this.introDuration, 1
        );

        const segmentIndex = progress < 0.5 ? 0 : 1;

        const t = segmentIndex === 0
            ? progress * 2
            : (progress - 0.5) * 2;

        const localPosition = cubicBezier(
            ...this.introSegments[segmentIndex], t
        );

        const localTarget = cubicBezier(
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(0, 0, -20),
            new THREE.Vector3(0, 0, -20),
            progress
        );

        this.applyCamera(
            this.toWorld(localPosition),
            this.toWorld(localTarget)
        );

        if (progress >= 1) {
            this.mode = 'follow';
            return true;
        }

        return false;
    }

    // Chase camera using continuously rebuilt Bezier curves
    updateFollow(dt) {
        const offsets = this.getViewOffsets();

        if (this.view === 'cockpit') {
            this.positionVelocity.copy(this.frameVelocity(offsets.position));
            this.targetVelocity.copy(this.frameVelocity(offsets.target));
            this.applyCamera(
                this.toWorld(offsets.position),
                this.toWorld(offsets.target)
            );

            return;
        }

        this.retargetTimer -= dt;

        if (!this.positionCurve ||
            this.retargetTimer <= 0) {

            const duration = 0.4;

            this.positionCurve = makeCurve(
                this.camera.position,
                this.toWorld(offsets.position),
                this.positionVelocity,
                duration
            );

            this.targetCurve = makeCurve(
                this.lookTarget,
                this.toWorld(offsets.target),
                this.targetVelocity,
                duration
            );

            this.retargetTimer = 0.1;
        }

        const position = advanceCurve(
            this.positionCurve, dt
        );

        const target = advanceCurve(
            this.targetCurve, dt
        );

        this.positionVelocity.copy(
            bezierVelocity(
                this.positionCurve,
                this.positionCurve.elapsed /
                    this.positionCurve.duration
            )
        );

        this.targetVelocity.copy(
            bezierVelocity(
                this.targetCurve,
                this.targetCurve.elapsed /
                    this.targetCurve.duration
            )
        );

        this.applyCamera(position, target);
    }

    // Transition curves are defined in ship-local coordinates
    beginTransition(nextView, duration = 1.2) {
        const offsets = this.getViewOffsets(nextView);

        const inverseRotation = this.ship
            .getWorldQuaternion(new THREE.Quaternion())
            .invert();

        const localPosition = this.toLocal(this.camera.position);
        const localTarget = this.toLocal(this.lookTarget);
        // Relative velocity subtracts translation AND rotational motion
        // of the ship frame before converting to local axes.
        const localVelocity = this.positionVelocity.clone()
            .sub(this.frameVelocity(localPosition))
            .applyQuaternion(inverseRotation);
        const localTargetVelocity = this.targetVelocity.clone()
            .sub(this.frameVelocity(localTarget))
            .applyQuaternion(inverseRotation);

        this.transition = {
            position: makeCurve(
                this.toLocal(this.camera.position),
                offsets.position,
                localVelocity,
                duration
            ),

            target: makeCurve(
                this.toLocal(this.lookTarget),
                offsets.target,
                localTargetVelocity,
                duration
            )
        };

        this.view = nextView;
        this.mode = 'transition';
    }

    switchView() {
        if (this.mode !== 'follow') return;

        this.beginTransition(
            this.view === 'chase'
                ? 'cockpit'
                : 'chase'
        );
    }

    updateTransition(dt) {
        const position = advanceCurve(
            this.transition.position, dt
        );

        const target = advanceCurve(
            this.transition.target, dt
        );

        this.applyCamera(
            this.toWorld(position),
            this.toWorld(target)
        );

        if (this.transition.position.elapsed >=
            this.transition.position.duration) {

            this.transition = null;

            this.positionCurve = null;
            this.targetCurve = null;

            const offsets = this.getViewOffsets();
            this.positionVelocity.copy(this.frameVelocity(offsets.position));
            this.targetVelocity.copy(this.frameVelocity(offsets.target));

            this.retargetTimer = 0;
            this.mode = 'follow';

            return true;
        }

        return false;
    }

    // Enter free-camera God mode
    enterGodMode() {
        this.mode = 'god';
        this.frameDt = 0;

        const rotation = new THREE.Euler()
            .setFromQuaternion(
                this.camera.quaternion,
                'YXZ'
            );

        this.yaw = rotation.y;
        this.pitch = rotation.x;

        this.dragging = false;

        this.positionVelocity.set(0, 0, 0);
        this.targetVelocity.set(0, 0, 0);
        this.lookTarget.copy(this.camera.position).addScaledVector(
            new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion), 20
        );
    }

    updateGodMode(dt) {
        this.camera.rotation.set(
            this.pitch,
            this.yaw,
            0,
            'YXZ'
        );

        const direction = new THREE.Vector3();

        if (this.keys['KeyW']) direction.z -= 1;
        if (this.keys['KeyS']) direction.z += 1;
        if (this.keys['KeyA']) direction.x -= 1;
        if (this.keys['KeyD']) direction.x += 1;

        direction.applyQuaternion(
            this.camera.quaternion
        );

        if (this.keys['KeyQ']) direction.y -= 1;
        if (this.keys['KeyE']) direction.y += 1;

        if (direction.lengthSq() > 0) {
            direction.normalize();
        }

        const moveSpeed =
            this.keys['ShiftLeft'] ||
            this.keys['ShiftRight']
                ? 90
                : 20;

        this.positionVelocity.copy(direction)
            .multiplyScalar(moveSpeed);

        this.camera.position.addScaledVector(
            this.positionVelocity, dt
        );

        const forward = new THREE.Vector3(0, 0, -1)
            .applyQuaternion(this.camera.quaternion);

        const newTarget = this.camera.position
            .clone()
            .addScaledVector(forward, 20);

        if (dt > 0) {
            this.targetVelocity.copy(newTarget)
                .sub(this.lookTarget)
                .divideScalar(dt);
        }

        this.lookTarget.copy(newTarget);
    }

    exitGodMode() {
        this.dragging = false;

        this.beginTransition(this.view, 2);
    }

    update(dt) {
        this.sampleShipFrame(dt);
        switch (this.mode) {
            case 'intro':
                return this.updateIntro(dt);

            case 'transition':
                return this.updateTransition(dt);

            case 'god':
                this.updateGodMode(dt);
                break;

            default:
                this.updateFollow(dt);
                break;
        }

        return false;
    }
}