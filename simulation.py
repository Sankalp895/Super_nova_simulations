import numpy as np

class ParticleSystem:
    def __init__(self, num_particles: int):
        self.num_particles = num_particles
        
        self.pos = np.zeros((3, num_particles), dtype=np.float32)
        self.vel = np.zeros((3, num_particles), dtype=np.float32)
        self.acc = np.zeros((3, num_particles), dtype=np.float32)
        self.mass = np.ones(num_particles, dtype=np.float32)

        self.phase = "HOVER" 
        
        self.k = 0.1 
        self.target_radius = 50.0
        self.turbulence_strength = 2.0 

        self.G = 10.0 
        self.central_mass = 10000.0 
        self.softening = 5.0 # epsilon thingy
        self.max_velocity = 20.0 

        self.k_bounce = 0.8 
        self.drag = 0.1 
        self.collapse_threshold = 5.0 
        self.mean_radius = 0.0 

        self.v_limit = 40.0 
        self.colors = np.zeros((num_particles, 3), dtype=np.float32) 
        
        self.lut_size = 256
        self.color_lut = np.zeros((self.lut_size, 3), dtype=np.float32)
        self._initialize_lut()

    def _initialize_lut(self):
        for i in range(self.lut_size):
            t = i / (self.lut_size - 1)
            if t < 0.25: 
                self.color_lut[i] = [0, t * 4, 1]
            elif t < 0.5: 
                self.color_lut[i] = [ (t-0.25)*4, 1, 1]
            elif t < 0.75: 
                self.color_lut[i] = [1, 1, 1 - (t-0.5)*4]
            else: 
                self.color_lut[i] = [1, 1 - (t-0.75)*4, 0]

    def spawn_star(self, radius: float = 100.0):
        u = np.random.uniform(-1, 1, self.num_particles)
        phi = np.random.uniform(0, 2 * np.pi, self.num_particles)
        theta = np.arccos(u)
        
        r_rand = np.random.uniform(0, 1, self.num_particles)
        r = radius * np.cbrt(r_rand) # sphere volume math is hard
        
        x = r * np.sin(theta) * np.cos(phi)
        y = r * np.sin(theta) * np.sin(phi)
        z = r * np.cos(theta)
        
        self.pos[0, :] = x.astype(np.float32)
        self.pos[1, :] = y.astype(np.float32)
        self.pos[2, :] = z.astype(np.float32)
        self.vel.fill(0.0)

    def apply_forces_phase1(self, dt: float):
        dist_sq = np.sum(self.pos**2, axis=0)
        dist = np.sqrt(dist_sq)
        
        dist = np.maximum(dist, 1e-5)
        direction = self.pos / dist 
        displacement = dist - self.target_radius
        restoring_force_mag = -self.k * displacement
        self.acc += restoring_force_mag * direction
        
        turbulence = np.random.uniform(-1.0, 1.0, (3, self.num_particles)).astype(np.float32)
        self.acc += turbulence * (self.turbulence_strength * dt) 

    def apply_forces_phase2(self, dt: float):
        dist_sq = np.sum(self.pos**2, axis=0)
        softened_dist_sq = dist_sq + self.softening**2
        inv_dist3 = softened_dist_sq**(-1.5) 
        
        orbital_acc = -self.G * self.central_mass * inv_dist3 * self.pos
        self.acc += orbital_acc

    def apply_bounce(self):
        self.vel *= -self.k_bounce

    def update(self, dt: float):
        dist_sq = np.sum(self.pos**2, axis=0)
        dist = np.sqrt(dist_sq)
        self.mean_radius = np.mean(dist)

        # check if we should pop
        if self.phase == "COLLAPSE" and self.mean_radius < self.collapse_threshold:
            print(f">>> [TRIGGER] Mean Radius {self.mean_radius:.2f} < {self.collapse_threshold}. Initiating BOUNCE!")
            self.apply_bounce()
            self.phase = "EXPLOSION"

        self.acc.fill(0.0)
        
        if self.phase == "HOVER":
            self.apply_forces_phase1(dt)
        elif self.phase == "COLLAPSE":
            self.apply_forces_phase2(dt)
        elif self.phase == "EXPLOSION":
            pass
            
        self.vel += self.acc * dt
        
        if self.phase == "EXPLOSION":
            self.vel *= (1.0 - self.drag * dt)

        if self.phase in ["COLLAPSE", "EXPLOSION"] and self.max_velocity > 0:
            speed_sq = np.sum(self.vel**2, axis=0)
            over_limit = speed_sq > self.max_velocity**2 
            
            if np.any(over_limit):
                speed = np.sqrt(speed_sq[over_limit])
                self.vel[:, over_limit] *= (self.max_velocity / speed)

        self.pos += self.vel * dt

    def map_physics_to_color(self):
        speed_sq = np.sum(self.vel**2, axis=0)
        speed = np.sqrt(speed_sq)
        
        intensity = np.clip(speed / self.v_limit, 0.0, 1.0)
        indices = (intensity * (self.lut_size - 1)).astype(np.int32)
        
        self.colors[:] = self.color_lut[indices]
        return self.colors

    def get_bounds(self):
        return (
            self.pos[0].min(), self.pos[0].max(),
            self.pos[1].min(), self.pos[1].max(),
            self.pos[2].min(), self.pos[2].max()
        )
