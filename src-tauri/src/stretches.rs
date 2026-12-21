pub struct Stretch {
    pub name: &'static str,
    pub how: &'static str,
}

pub const STAND: &[Stretch] = &[
    Stretch { name: "Chest opener", how: "Clasp your hands behind your back, straighten your arms and lift your chest. Hold for 20 seconds." },
    Stretch { name: "Shoulder rolls", how: "Roll your shoulders up, back and down 10 times, then 10 times forward." },
    Stretch { name: "Overhead reach", how: "Lace your fingers, press your palms toward the ceiling and lean slowly left, then right. 20 seconds." },
    Stretch { name: "Calf raises", how: "Rise onto your toes, then lower slowly. 15 times, holding the desk if you need to." },
    Stretch { name: "Standing quad stretch", how: "Hold the desk, bend one knee and hold your ankle behind you. 30 seconds each side." },
    Stretch { name: "Standing hamstring stretch", how: "Rest a heel on a low step or chair, keep your back straight and lean forward from the hips. 30 seconds each side." },
    Stretch { name: "Desk push-ups", how: "Put your hands on the edge of the desk, step back and do 10 slow push-ups." },
    Stretch { name: "Neck rolls", how: "Drop your chin and slowly roll your head from one shoulder to the other. 5 times each way." },
];

pub const SIT: &[Stretch] = &[
    Stretch { name: "Seated twist", how: "Sit tall, hold the back of your chair and turn your upper body. 20 seconds each side." },
    Stretch { name: "Wrist stretch", how: "Hold one arm out, palm up, and gently pull your fingers back with the other hand. 15 seconds, then palm down. Switch hands." },
    Stretch { name: "Chin tucks", how: "Sit tall and draw your chin straight back. Hold for 3 seconds. 10 times." },
    Stretch { name: "Eye break", how: "Look at something about 20 feet away for 20 seconds, and blink a few times." },
    Stretch { name: "Ankle circles", how: "Lift one foot and draw slow circles. 10 each way, then switch feet." },
    Stretch { name: "Upper back stretch", how: "Hold your arms out in front, round your upper back and push your hands away. 20 seconds." },
    Stretch { name: "Posture check", how: "Feet flat, shoulders down and back, screen at eye level. Relax your jaw." },
];

pub const WALK: &[Stretch] = &[
    Stretch { name: "Easy walk", how: "Walk at a relaxed pace and let your arms swing." },
    Stretch { name: "Water refill", how: "Walk to refill your water bottle." },
    Stretch { name: "Take the stairs", how: "Go up a flight of stairs and back down, if you have them nearby." },
    Stretch { name: "Window break", how: "Walk to a window and look at something far away for a minute." },
];
