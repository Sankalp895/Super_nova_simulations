import numpy as np
from simulation import ParticleSystem

def main():
    N = 10000
    radius = 50.0
    dt = 0.1
    
    print(f"Initializing ParticleSystem with {N} particles...")
    ps = ParticleSystem(N)
    
    print(f"Spawning star with desired radius {radius}...")
    ps.spawn_star(radius)
    # Set target radius to be the same to see if it holds
    ps.target_radius = radius 
    
    # ------------------
    # PHASE 1: HOVER
    # ------------------
    print("\n[PHASE 1] Starting HOVER phase (100 steps)...")
    ps.phase = "HOVER"
    ps.k = 0.5 # Test stiffness
    
    for i in range(100):
        ps.update(dt)
        if i % 20 == 0:
            dist = np.linalg.norm(ps.pos, axis=0)
            mean_r = np.mean(dist)
            print(f"  Step {i:03d} | Mean Radius: {mean_r:.2f} | k={ps.k}, R_target={ps.target_radius}")
            
    # Verify parameter tuning at runtime
    print("\n[PHASE 1] Runtime Tuning: Expanding Target Radius to 70.0...")
    ps.target_radius = 70.0
    for i in range(50):
        ps.update(dt)
    dist = np.linalg.norm(ps.pos, axis=0)
    print(f"  Step 150 | Mean Radius: {np.mean(dist):.2f} (Should be expanding towards 70)")

    # ------------------
    # PHASE 2 & 3: COLLAPSE & BOUNCE
    # ------------------
    print("\n[PHASE 2] Starting COLLAPSE towards BOUNCE...")
    ps.phase = "COLLAPSE"
    ps.max_velocity = 50.0 
    ps.collapse_threshold = 15.0 # Set a higher threshold to trigger sooner for demo
    ps.k_bounce = 1.2 # Make it expand faster than it collapsed
    ps.drag = 0.5 
    
    for i in range(200):
        ps.update(dt)
        
        # Map colors based on current physics
        colors = ps.map_physics_to_color()
        
        if i % 20 == 0 or ps.phase == "EXPLOSION":
             # Sample a few color values to verify mapping
             avg_color = np.mean(colors, axis=0)
             print(f"  Step {i:03d} | Mean Radius: {ps.mean_radius:.2f} | Phase: {ps.phase} | Avg Color RGB: {avg_color}")
             
             if ps.phase == "EXPLOSION":
                 # Run a few steps of explosion then break
                 for _ in range(40): 
                     ps.update(dt)
                     ps.map_physics_to_color()
                 
                 final_colors = ps.map_physics_to_color()
                 print(f"  Final Explosion Step | Mean Radius: {ps.mean_radius:.2f} | Final Avg Color: {np.mean(final_colors, axis=0)}")
                 break

    if ps.phase == "EXPLOSION":
         print("\nSUCCESS: State Transition and Bounce verified.")
    else:
         print("\nWARNING: Collapse did not reach threshold for bounce.")


if __name__ == "__main__":
    main()
