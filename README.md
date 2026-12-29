![Coralchemy: two dosing pumps in the web interface](docs/cover.png)

# Coralchemy

**Created by [MadeinTaly](https://github.com/MadeinTaly)** · Copyright © 2026 MadeinTaly · [AGPL-3.0](LICENSE)

Dosing pumps and pH/temperature probes for reef aquariums, on ESP32-C3. Each device works on its own; together they share
their state over ESP-NOW and Wi-Fi at the same time.

**[Open the playground](https://madeintaly.github.io/Coralchemy/playground/)**: the real interface and the real dosing rules, compiled from the firmware to WebAssembly,
on a simulated tank. Speed up time, cut the power, set the clock wrong, block a pump, and watch what really reaches the tank.

Pages in English, Italian, German, French and Spanish. Alerts and confirmations from the device are in Italian or English.
Code comments are in Italian.

> **Status: in use by the author, but only recently.** It has not run long enough to promise anything. The failure tests
> described below run in simulation. Do the first runs with water and a measuring cylinder, outside the tank.

## Doser

- 1 to 8 peristaltic pumps, one running at a time.
- **A hard limit per pump**, valid for the calendar day and for any 23 hours, kept across restarts. Every dose is recorded
  before the pump starts: a power cut can give less, never more. Missed doses are never made up.
- Changes that affect what reaches the tank need a confirmation enforced by the firmware; resetting the count needs two.
- **Pause**: suspend every schedule for an hour, a day or until you resume, kept across restarts. Doses that fall in the pause are not made up.
  Stopping the pumps only ends the current dose, and the page says when the next one runs.
- The page warns before a dose is going to be skipped because the limit is reached.
- Guided calibration over 3 minutes: a first result, or one more than 10 % off, must be repeated within 10 %. A reminder arrives after 30 days.
- Current sensing detects a blocked, disconnected or shorted pump. The normal current of each pump is learned during calibration. The BOOT button stops the pumps even if the network hangs.
- Water test log: enter KH, calcium, magnesium, nitrate and phosphate. It works out the daily
  consumption of KH, calcium and magnesium and suggests a dose. It never changes the dose by itself.
- Estimated bottle level, alerts through any endpoint that accepts `{"text","topic"}`.
- Pump models: pick yours, and a calibration far from its nominal flow rate is questioned. Pumps faster than 20 ml/min are refused.
- Product showcase: pick a known supplement or carbon source, vodka included, and its type and the maker's maximum are filled in.
- Configurable look: bottle, illustration, pump cover and colours, or a photo of your own label. Live preview, saved from the page or from a
  [YAML file](docs/pumps.yaml). Drawing only: it cannot change doses or limits.
- Six page themes, light and dark, with your own control colour and text size, on the doser and on the probes. Saved in the browser; red stays reserved for stop and faults.
- 30 days of history, kept across restarts by an MQTT broker; without one it starts over.
- Optional, read-only, over the same broker: shows the light of a [Heliarch](https://github.com/MadeinTaly/Heliarch) lamp next to pH and doses.

## Probes

pH and temperature through an ADS1115, guided two-point pH calibration, electrode health, thresholds with alerts, three days
of history (kept by the broker, as above). `GET /api` returns the readings as JSON, ready for a Home Assistant REST sensor.

Devices exchange **state only, never commands**, and no reading from another device can change a dose. If one goes silent for 15
minutes, or never comes back after a power cut, the others send an alert.

## Wiring the doser

| ESP32-C3 Super Mini | To |
|---|---|
| GPIO4, 5, 3, 10, 0, 1, 7, 20 | IN1 of the DRV8871 for pump 1 to 8 |
| GND | IN2 of every DRV8871 |
| GPIO6, GPIO2 | SDA, SCL of the INA3221, one module every three pumps (0x40, 0x41, 0x42) |
| 5V | 5 V from a step-down converter, set **before** connecting it |

**Power the INA3221 and ADS1115 modules from 3.3 V, never 5 V**: their I2C pull-ups go to their own supply, and the ESP32 pins
do not tolerate 5 V. All grounds are common.

Add a 4.7 kΩ resistor between each IN1 and GND, so the pumps stay off while the chip starts. Feed each driver through one
INA3221 channel. The VM pin of the DRV8871 carries the motor voltage: never connect it to the ESP32.

Probes: ADS1115 on GPIO8 (SDA) and GPIO9 (SCL); A0 thermistor, A1 pH amplifier, A3 half of the supply voltage.

## Parts

| Part | What to look for |
|---|---|
| Pump | 12 V brushed peristaltic, 1 to 20 ml/min: calibration refuses anything faster. Reference: Kamoer KFS-HB2B06, about 4 ml/min, 0.4 A rated, BPT tube rated for 1000 h |
| Driver | DRV8871, one per pump, with an electrolytic capacitor on the 12 V side (470 µF, 25 V or more) |
| Current sensor | INA3221 with 0.1 Ω shunts: up to 1.6 A per channel, 26 V at most |
| Supply | 12 V, 2 A: one pump runs at a time. Step-down to 5 V, 1 A or more for the ESP32 |
| pH | DFRobot Gravity V2 or another amplifier with an output of 0 to 3 V |

Do not connect USB and the external 5 V at the same time: many ESP32-C3 Super Mini boards have no protection between the two.
Keep the electronics in a closed box, away from splashes and salt.

## Build

```
cp doser/secrets.h.example doser/secrets.h     # set at least AP_PASS
cp probes/secrets.h.example probes/secrets.h     # same
arduino-cli compile --library node --fqbn esp32:esp32:esp32c3:CDCOnBoot=cdc,PartitionScheme=min_spiffs doser
arduino-cli compile --library node --fqbn esp32:esp32:esp32c3:CDCOnBoot=cdc,PartitionScheme=min_spiffs probes
```

Tested with the `esp32:esp32` 4.0.0 core and ArduinoJson 7.4.3; the probes also need Adafruit ADS1X15. Without a known
network the device opens its own access point with a setup page. New firmware reverts by itself if Wi-Fi does not hold.

`/` loads the full interface from `UI_URL`, for example `https://madeintaly.github.io/Coralchemy/ui/`. If it cannot be
reached, the device falls back to a minimal page stored on board, with the essential commands.

## Tests

`test/run.sh` checks the dosing rules on a computer (`CXX` picks the compiler, `ARDUINOJSON` the library folder; it also needs Node.js). `sim/test.sh` builds the **actual firmware** for Linux and runs it in a
simulated house, measuring the millilitres that really reach the tank: power cuts in the middle of a dose, router and broker
failures, clock jumps, blocked pumps, forged messages, accelerated weeks of random faults. It needs Linux and a
toolchain folder, `~/.cache/coralchemy-tools` or `CORALCHEMY_TOOLS`, with: `cxx` (a wrapper around `zig c++`), `data/` and `user/`
(the arduino-cli data and sketchbook folders).

## Limits you must know

- **A pump that runs by itself cannot be stopped by software.** You get an alert, but it runs until power is removed. It is
  unlikely: at rest the DRV8871 disconnects both motor wires, so one failed transistor is not enough. It takes a double failure,
  a GPIO stuck high, or a positive voltage touching IN1. Fill the bottles for a week, not for a month.
- Keep the tube outlet above the water to avoid siphoning.
- The day changes at midnight of the configured time zone, Italy by default: set `TZ_RULE` elsewhere.
- After more than 30 minutes without power, earlier doses still count towards the limit for 23 hours of operation, because the
  time that passed cannot be verified. Some doses may be skipped after a long power cut.
- Suggested doses and spacing are cautious indications, not a substitute for the product label and your own tests.

| Folder | Content |
|---|---|
| `doser/`, `probes/` | firmware of the doser and of the probes |
| `node/` | shared base: Wi-Fi, setup portal, updates, alerts, history, links between devices |
| `ui/`, `ui/lang/` | full interfaces and their translations |
| `demo/`, `playground/` | the interfaces on simulated devices; `playground/build.sh` compiles the dosing rules for the browser |
| `sim/`, `test/` | simulated house and rule tests |
