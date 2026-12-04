/* 📷 미니어처 시점 — 위에서 비스듬히 내려다보는 정사영 카메라 (방향 1 : 0.8 : 1)
   az = 땅 위에서 도는 방향. basis(az): r = 화면 오른쪽, u = 화면 위쪽, d = 화면에서 카메라 쪽 */
import * as THREE from 'three';

export const ELEV = Math.atan2(.8, Math.SQRT2);
export const cE = Math.cos(ELEV), sE = Math.sin(ELEV);
export const basis = az => ({ r: new THREE.Vector3(Math.cos(az), 0, -Math.sin(az)), u: new THREE.Vector3(-sE * Math.sin(az), cE, -sE * Math.cos(az)), d: new THREE.Vector3(cE * Math.sin(az), sE, cE * Math.cos(az)) });
