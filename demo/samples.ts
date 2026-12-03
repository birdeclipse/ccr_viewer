import type { Ccr } from "../src/model";
import { dump, netlist } from "./netlist";

/** Sample dumps by group, keyed "circuit · net". */
export const groups: Record<string, Record<string, Ccr>> = {};

/**
 * `devs` and `values` as in `netlist`. `show` lists the nets to dump: "NET" is the usual
 * upstream dump (conducting devices, toward the net's logic value), "NET!" is every device in
 * both directions.
 */
function add(group: string, title: string, devs: string, values: string, show: string) {
  const scope = "top." + title.toLowerCase().replace(/\W+/g, "_").replace(/^_|_$/g, "");
  const circuit = netlist(scope, devs, values);
  for (const item of show.split(" ")) {
    const all = item.endsWith("!");
    const net = all ? item.slice(0, -1) : item;
    try {
      (groups[group] ??= {})[`${title} · ${net}${all ? " (all devices)" : ""}`] = dump(circuit, net, all);
    } catch (e) {
      throw new Error(`${title}: ${e instanceof Error ? e.message : e}`);
    }
  }
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

// ───────────────────────────────────────────── Basic ─────────────────────────────────────────────
const BASIC = "Basic";

add(BASIC, "NOR2", `
  MP1 p Y A n1
  MP2 p n1 B VDDM
  MN1 n Y A VSS
  MN2 n Y B VSS`, "A=0 B=1 Y=0 n1=X:0.28", "Y! Y");

add(BASIC, "Nested series/parallel", `
  MN0 n Y g0 a
  MN1 n a g1 b
  MN2 n b g2 d
  MN3 n a g3 d
  MN4 n a g4 c
  MN5 n c g5 d
  MN6 n c g6 d
  MN7 n d g7 VSS`, "Y=0 a=0 b=X:0.31 c=0 d=0 g0=1 g1=1 g2=0 g3=0 g4=1 g5=0 g6=1 g7=1", "Y!");

add(BASIC, "8-deep stack",
  range(8).map(i => `MN${i} n ${i ? "x" + i : "Y"} en${i} ${i < 7 ? "x" + (i + 1) : "VSS"}`).join("\n"),
  "Y=0 " + range(8).map(i => `en${i}=1` + (i ? ` x${i}=0` : "")).join(" "), "Y");

add(BASIC, "16-way dynamic OR",
  range(16).map(i => `MNa${i} n Y sel${i} m${i}\nMNb${i} n m${i} clk VSS`).join("\n"),
  "Y=0 clk=1 " + range(16).map(i => `sel${i}=${i === 3 ? 1 : 0} m${i}=0`).join(" "), "Y! Y");

add(BASIC, "Bridge (not series-parallel)", `
  MA n Y a x
  ME n Y e y
  MC n x c y
  MB n x b VSS
  MD n y d VSS`, "Y=0 a=1 b=1 c=1 d=1 e=1 x=0 y=0", "Y");

add(BASIC, "60 parallel devices",
  range(60).map(i => `MN${i} n Y g${i} VSS`).join("\n"),
  "Y=0 " + range(60).map(i => `g${i}=1`).join(" "), "Y");

// ───────────────────────────────────────── Standard cells ─────────────────────────────────────────
const CELL = "Standard cells";

add(CELL, "INV", `
  MP p Y A VDD
  MN n Y A VSS`, "A=0 Y=1", "Y!");

add(CELL, "NAND2", `
  MP1 p Y A VDD
  MP2 p Y B VDD
  MN1 n Y A n1
  MN2 n n1 B VSS`, "A=1 B=1 Y=0 n1=0", "Y! Y");

add(CELL, "NAND3", `
  MP1 p Y A VDD
  MP2 p Y B VDD
  MP3 p Y C VDD
  MN1 n Y A n1
  MN2 n n1 B n2
  MN3 n n2 C VSS`, "A=1 B=0 C=1 Y=1 n1=X:0.5 n2=0", "Y! Y");

add(CELL, "NOR3", `
  MP1 p n1 A VDD
  MP2 p n2 B n1
  MP3 p Y C n2
  MN1 n Y A VSS
  MN2 n Y B VSS
  MN3 n Y C VSS`, "A=0 B=0 C=0 Y=1 n1=1 n2=1", "Y! Y");

add(CELL, "AOI21", `
  MPA p n1 A VDD
  MPB p n1 B VDD
  MPC p Y C n1
  MNA n Y A n2
  MNB n n2 B VSS
  MNC n Y C VSS`, "A=0 B=1 C=0 Y=1 n1=1 n2=0", "Y! Y");

add(CELL, "AOI22", `
  MPA p n1 A VDD
  MPB p n1 B VDD
  MPC p Y C n1
  MPD p Y D n1
  MNA n Y A n2
  MNB n n2 B VSS
  MNC n Y C n3
  MND n n3 D VSS`, "A=1 B=1 C=0 D=1 Y=0 n1=0 n2=0 n3=0", "Y! Y");

add(CELL, "OAI21", `
  MPA p Y A n1
  MPB p n1 B VDD
  MPC p Y C VDD
  MNA n n2 A VSS
  MNB n n2 B VSS
  MNC n Y C n2`, "A=1 B=0 C=1 Y=0 n1=1 n2=0", "Y! Y");

add(CELL, "OAI22", `
  MPA p Y A n1
  MPB p n1 B VDD
  MPC p Y C n3
  MPD p n3 D VDD
  MNA n Y A n2
  MNB n Y B n2
  MNC n n2 C VSS
  MND n n2 D VSS`, "A=0 B=0 C=1 D=0 Y=1 n1=1 n3=1 n2=0", "Y! Y");

add(CELL, "AOI211", `
  MPA p n1 A VDD
  MPB p n1 B VDD
  MPC p n2 C n1
  MPD p Y D n2
  MNA n Y A n3
  MNB n n3 B VSS
  MNC n Y C VSS
  MND n Y D VSS`, "A=1 B=0 C=0 D=0 Y=1 n1=1 n2=1 n3=X:0.5", "Y! Y");

add(CELL, "Tristate inverter", `
  MP1 p n1 A VDD
  MP2 p Y ENB n1
  MN2 n Y EN n2
  MN1 n n2 A VSS`, "A=0 EN=1 ENB=0 Y=1 n1=1 n2=X:0.5", "Y! Y");

add(CELL, "MUX2 (transmission gates)", `
  MPA p AN A VDD
  MNA n AN A VSS
  MPB p BN B VDD
  MNB n BN B VSS
  MPS p SB S VDD
  MNS n SB S VSS
  TAN n AN SB M
  TAP p AN S M
  TBN n BN S M
  TBP p BN SB M
  MPY p Y M VDD
  MNY n Y M VSS`, "A=0 B=1 S=0 SB=1 AN=1 BN=0 M=1 Y=0", "M M! Y");

add(CELL, "D latch (transparent)", `
  MPD p DN D VDD
  MND n DN D VSS
  TN n DN CK M
  TP p DN CKB M
  MPQ p Q M VDD
  MNQ n Q M VSS
  MPF1 p f1 Q VDD
  MPF2 p M CK f1
  MNF2 n M CKB f2
  MNF1 n f2 Q VSS
  MPC p CKB CK VDD
  MNC n CKB CK VSS`, "CK=1 CKB=0 D=1 DN=0 M=0 Q=1 f2=0", "M M! Q");

add(CELL, "DFF (master-slave, CK high)", `
  MPD p DN D VDD
  MND n DN D VSS
  T1N n DN CKB m1
  T1P p DN CK m1
  MPI1 p m2 m1 VDD
  MNI1 n m2 m1 VSS
  F1P1 p a1 m2 VDD
  F1P2 p m1 CKB a1
  F1N2 n m1 CK a2
  F1N1 n a2 m2 VSS
  T2N n m2 CK s1
  T2P p m2 CKB s1
  MPI2 p QN s1 VDD
  MNI2 n QN s1 VSS
  F2P1 p b1 QN VDD
  F2P2 p s1 CK b1
  F2N2 n s1 CKB b2
  F2N1 n b2 QN VSS
  MPQ p Q QN VDD
  MNQ n Q QN VSS`, "CK=1 CKB=0 D=1 DN=0 m1=0 m2=1 s1=1 QN=0 Q=1 a2=0 b1=1", "s1 m1 s1! Q");

add(CELL, "Mirror full adder", `
  MNA1 n CON A x1
  MNB1 n x1 B VSS
  MNC n CON CI x2
  MNA2 n x2 A VSS
  MNB2 n x2 B VSS
  MPA1 p y1 A VDD
  MPB1 p CON B y1
  MPA2 p y2 A VDD
  MPB2 p y2 B VDD
  MPC p CON CI y2
  MNSA n SN A z1
  MNSB n z1 B z2
  MNSC n z2 CI VSS
  MNSN n SN CON z3
  MNS1 n z3 A VSS
  MNS2 n z3 B VSS
  MNS3 n z3 CI VSS
  MPSA p w1 A VDD
  MPSB p w2 B w1
  MPSC p SN CI w2
  MPSN p SN CON w3
  MPS1 p w3 A VDD
  MPS2 p w3 B VDD
  MPS3 p w3 CI VDD`,
  "A=1 B=0 CI=1 CON=0 SN=1 x1=0 x2=0 y1=0 y2=1 z1=X:0.5 z2=0 z3=0 w3=1", "CON CON! SN SN!");

// ────────────────────────────────────────────── SRAM ──────────────────────────────────────────────
const SRAM = "SRAM";

const cell6t = (i: number, bl: string, blb: string, wl: string) => `
  PUL${i} p Q${i} QB${i} VDD
  PDL${i} n Q${i} QB${i} VSS
  PGL${i} n ${bl} ${wl} Q${i}
  PUR${i} p QB${i} Q${i} VDD
  PDR${i} n QB${i} Q${i} VSS
  PGR${i} n ${blb} ${wl} QB${i}`;

// Two cells on one bitline pair, with precharge/equalise and a write driver behind a column gate.
const COLUMN_6T = cell6t(0, "BL", "BLB", "WL0") + cell6t(1, "BL", "BLB", "WL1") + `
  PCL p BL PREB VDD
  PCR p BLB PREB VDD
  PEQ p BL PREB BLB
  WGL n BL WEN WBL
  WGR n BLB WEN WBLB
  WPL p WBL DB VDD
  WNL n WBL DB VSS
  WPR p WBLB D VDD
  WNR n WBLB D VSS`;
const IDLE_6T = "WL1=0 D=0 DB=1 Q1=0 QB1=1 WBL=0 WBLB=1";

add(SRAM, "6T column, hold + precharge", COLUMN_6T,
  `${IDLE_6T} WL0=0 PREB=0 WEN=0 Q0=1 QB0=0 BL=1 BLB=1`, "Q0 QB0 BL BL!");
add(SRAM, "6T column, read 0", COLUMN_6T,
  `${IDLE_6T} WL0=1 PREB=1 WEN=0 Q0=0:0.1 QB0=1 BL=X:0.62 BLB=1`, "BL BLB Q0 BL!");
add(SRAM, "6T column, write 0 over 1", COLUMN_6T,
  `${IDLE_6T} WL0=1 PREB=1 WEN=1 Q0=X:0.3 QB0=X:0.2 BL=0 BLB=1`, "Q0 QB0 Q0!");

// One full 8T cell plus the read stacks of three neighbours, read precharge, keeper and sense inverter.
add(SRAM, "8T read bitline", cell6t(0, "WBL", "WBLB", "WWL0") +
  range(4).map(i => `\nRPD${i} n rn${i} QB${i} VSS\nRPG${i} n RBL RWL${i} rn${i}`).join("") + `
  RPC p RBL RPREB VDD
  RKP p RBL ROUT VDD
  RIP p ROUT RBL VDD
  RIN n ROUT RBL VSS`,
  "WWL0=0 WBL=1 WBLB=1 Q0=0 QB0=1 QB1=0 QB2=1 QB3=0 RWL0=1 RWL1=0 RWL2=0 RWL3=0 RPREB=1 RBL=X:0.45 ROUT=0 rn0=0 rn2=0",
  "RBL RBL! QB0 ROUT");

add(SRAM, "Latch-type sense amp", `
  MPT p ST SC VDD
  MNT n ST SC tail
  MPC p SC ST VDD
  MNC n SC ST tail
  MTAIL n tail SAE VSS
  PGT p BL SAE ST
  PGC p BLB SAE SC
  PRT p ST SPREB VDD
  PRC p SC SPREB VDD
  PEQ p ST SPREB SC
  PCL p BL PREB VDD
  PCR p BLB PREB VDD
  PGL n BL WL Q
  PDL n Q QB VSS`, "SAE=1 SPREB=1 PREB=1 WL=1 QB=1 Q=0 BL=X:0.65 BLB=1 ST=0 SC=1 tail=0", "ST SC ST!");

add(SRAM, "StrongARM sense amp", `
  MTAIL n tail SAE VSS
  MI1 n d1 BL tail
  MI2 n d2 BLB tail
  MX1 n OL OR d1
  MX2 n OR OL d2
  MP1 p OL OR VDD
  MP2 p OR OL VDD
  PR1 p OL SAE VDD
  PR2 p OR SAE VDD
  PR3 p d1 SAE VDD
  PR4 p d2 SAE VDD`, "SAE=1 BL=1 BLB=X:0.7 OL=0 OR=1 tail=0 d1=0 d2=0", "OL OR OL!");

// ───────────────────────────────────────── Level shifters ─────────────────────────────────────────
// Topologies of Li et al., "A Comprehensive Study on the Design Methodology of Level Shifter
// Circuits", IEEE TCAS-I 70(1), 2023, by figure. A trailing "on" marks a device that conducts
// although its gate reads logic 1/0 (diode-connected, or a cascode biased from a mid supply).
const LS = "Level shifters (Li et al. 2023)";
const IN_HIGH = "IN=1:0.4 INB=0";
const N_PAIR = `
  NM1 n OUTB IN VSS
  NM2 n OUT INB VSS`;

add(LS, "Fig. 3(b) DCVS", `
  PM1 p OUTB OUT VDDH
  PM2 p OUT OUTB VDDH` + N_PAIR, `${IN_HIGH} OUT=1 OUTB=0`, "OUT OUTB OUT!");

add(LS, "Fig. 3(c) current mirror", `
  PM1 p n1 n1 VDDH
  PM2 p OUT n1 VDDH
  NM1 n n1 IN VSS
  NM2 n OUT INB VSS`, `${IN_HIGH} n1=X:0.3 OUT=1`, "OUT n1 OUT!");

add(LS, "Fig. 5(b) inverter-based input", `
  PX1 p t1 OUTB VDDH
  PM1 p OUT INB t1
  NM1 n OUT INB VSS
  PX2 p t2 OUT VDDH
  PM2 p OUTB IN t2 on
  NM2 n OUTB IN VSS`, `${IN_HIGH} OUT=1 OUTB=0 t1=1`, "OUT OUTB OUTB!");

add(LS, "Fig. 5(c) multiple N-type input", `
  PM1 p OUTB OUT VDDH
  PM2 p OUT OUTB VDDH
  NM1a n OUTB IN VSS
  NM1b n OUTB IN VSS
  NM1c n OUTB IN VSS
  NM2a n OUT INB VSS
  NM2b n OUT INB VSS
  NM2c n OUT INB VSS`, `${IN_HIGH} OUT=1 OUTB=0`, "OUTB OUT!");

add(LS, "Fig. 5(d) single-ended input A", `
  PM1 p n1 n1 VDDH
  PM2 p OUT n1 VDDH
  NM1 n n1 VDDL VSS
  NM2 n OUT IN VSS`, "IN=1:0.4 n1=X:0.55 OUT=0", "OUT n1 OUT!");

add(LS, "Fig. 5(e) single-ended input B", `
  PM1 p NA NB VDDH
  PM2 p NB NA VDDH
  NM1 n NA IN VSS
  NM2 n NB VDDL IN
  PMD p IN A VDDL
  NMD n IN A VSS`, "A=1:0.4 IN=0 NB=0 NA=1", "NB NA NB!");

add(LS, "Fig. 6 DCVS + P diodes", `
  PX1 p a1 OUT VDDH
  PD1 p OUTB OUTB a1
  PX2 p a2 OUTB VDDH
  PD2 p OUT OUT a2 on` + N_PAIR, `${IN_HIGH} OUTB=0 OUT=1:0.75 a2=1`, "OUT OUTB OUT!");

add(LS, "Fig. 6 DCVS + N diodes", `
  PX1 p a1 OUT VDDH
  ND1 n a1 a1 OUTB
  PX2 p a2 OUTB VDDH
  ND2 n a2 a2 OUT` + N_PAIR, `${IN_HIGH} OUTB=0 OUT=1:0.7 a2=1 a1=X:0.25`, "OUT OUTB OUT!");

add(LS, "Fig. 6 DCVS + top diodes", `
  PT1 p b1 OUTB VDDH
  PX1 p OUTB OUT b1
  PT2 p b2 OUT VDDH on
  PX2 p OUT OUTB b2` + N_PAIR, `${IN_HIGH} OUTB=0 OUT=1:0.75 b1=1 b2=1`, "OUT OUTB OUT!");

add(LS, "Fig. 6 auxiliary diode A", `
  PA1 p c1 NL VDDH
  PX1 p OUTB OUT c1
  PA2 p c2 NH VDDH
  PX2 p OUT OUTB c2` + N_PAIR, `${IN_HIGH} NL=X:0.3 NH=X:0.3 OUTB=0 OUT=1 c1=1 c2=1`, "OUT OUTB OUT!");

const AUX_TAIL = `
  PX1 p L R VDDH
  PX2 p R L VDDH
  PB1 p NH NH L on
  PB2 p NL NL R
  NM1 n NH INB VSS
  NM2 n NL IN VSS`;
const AUX_STATE = `${IN_HIGH} NL=0 NH=1:0.75 R=0:0.25 L=1`;

add(LS, "Fig. 6 auxiliary diode B", `
  PA1 p e1 NL VDDH
  PD1 p L L e1
  PA2 p e2 NH VDDH
  PD2 p R R e2` + AUX_TAIL, `${AUX_STATE} e1=1`, "NH NL NH!");

add(LS, "Fig. 6 auxiliary diode C", `
  PU1 p f1 NH VDDH
  PL1 p L NL f1
  PU2 p f2 NL VDDH
  PL2 p R NH f2` + AUX_TAIL, `${AUX_STATE} f1=1 f2=1`, "NH NL NH!");

add(LS, "Fig. 7 dynamic current limiter", `
  PM3 p n1 n1 VDDH
  PM2 p n2 n1 VDDH
  NM2 n n1 INB n3
  NM3 n n3 OUT VSS
  PM1 p X IN n2
  NM1 n X IN VSS
  PMB p OUT X VDDH
  NMB n OUT X VSS`, "IN=0 INB=1:0.4 OUT=1 X=X:0.5 n1=X:0.4 n2=1 n3=0", "X n1 OUT X!");

add(LS, "Fig. 8(b) cascode current mirror", `
  PM3 p a L VDDH
  PM1 p L R a
  PM4 p b L VDDH
  PM2 p R R b on
  NM1 n L IN VSS
  NM2 n R INB VSS`, `${IN_HIGH} L=X:0.3 R=1:0.75 a=1 b=1`, "R L R!");

add(LS, "Fig. 8(c) Wilson current mirror", `
  PM3 p a a VDDH
  PM4 p R a VDDH
  PM1 p L R a
  NM1 n L IN VSS
  NM2 n R INB VSS`, `${IN_HIGH} L=0 R=1 a=X:0.7`, "R L a R!");

add(LS, "Fig. 8(d) improved Wilson current mirror", `
  PM3 p a a VDDH
  PM4 p b a VDDH
  PM1 p L R a
  PM2 p R R b on
  NM1 n L IN VSS
  NM2 n R INB VSS`, `${IN_HIGH} L=0 R=1:0.75 a=X:0.7 b=1`, "R L R!");

add(LS, "Fig. 9 logic error correction", `
  PMH p H OUT VDDH
  NMH1 n H IN VSS
  NMH2 n h2 H VSS
  NMI n C IN h2
  NMIB n C INB l2
  NML n l2 OUT VSS
  PMC p C C VDDH
  PMT p T C VDDH
  PL p A IN T
  PR p B INB T
  NA n A A VSS
  NB n B A VSS
  NMO n OUT B VSS
  PMO p OUT C VDDH`, "IN=0 INB=1:0.4 OUT=X:0.5 C=X:0.4 H=1 h2=0 l2=0 T=1 A=X:0.45 B=0", "C OUT A B C! B!");

const CASCODE_STATE = "VDDH=1:1.8 VDDM=1:0.9 IN=1:0.9 INB=0";

add(LS, "Fig. 10(a) cascode, VDDM bias", `
  PX1 p HL HR VDDH
  PX2 p HR HL VDDH
  PC1 p OUTB VDDM HL on
  NC1 n OUTB VDDM ML
  NM1 n ML IN VSS
  PC2 p OUT VDDM HR on
  NC2 n OUT VDDM MR
  NM2 n MR INB VSS`, `${CASCODE_STATE} HL=0:1.2 HR=1 OUTB=0 OUT=1 ML=0 MR=1:0.6`, "OUT OUTB HL OUT!");

add(LS, "Fig. 10(b) cascode, VDDM DCVS", `
  PX1 p OUT2B OUT2 VDDH
  PX2 p OUT2 OUT2B VDDH
  PC1 p OUT1B VDDM OUT2B
  PS1 p VDDM OUT1B OUT2B
  NC1 n OUT1B VDDM ML
  NM1 n ML IN VSS
  PI1 p ML MR VDDM
  PI2 p MR ML VDDM
  PC2 p OUT1 VDDM OUT2 on
  PS2 p VDDM OUT1 OUT2
  NC2 n OUT1 VDDM MR
  NM2 n MR INB VSS`,
  `${CASCODE_STATE} ML=0 MR=1:0.9 OUT1B=0 OUT2B=X:0.9 OUT2=1 OUT1=1`, "OUT1 OUT2B OUT1B MR OUT2B!");

add(LS, "Fig. 11 two-stage (CM then DCVS)", `
  P1a p n1 n1 VDDM
  P1b p S1 n1 VDDM
  N1a n n1 IN VSS
  N1b n S1 INB VSS
  PI p S1B S1 VDDM
  NI n S1B S1 VSS
  P2a p O2B O2 VDDH
  P2b p O2 O2B VDDH
  N2a n O2B S1 VSS
  N2b n O2 S1B VSS
  PB p OUT O2B VDDH
  NB n OUT O2B VSS`, `${IN_HIGH} n1=X:0.25 S1=1:0.7 S1B=0 O2B=0 O2=1 OUT=1`, "S1 O2B OUT");

add(LS, "Fig. 12(a) buffer: inverter", `
  PM1 p OUT IN VDDH
  NM1 n OUT IN VSS`, "IN=0 OUT=1", "OUT!");

add(LS, "Fig. 12(b) buffer: stacked inverter", `
  PM2 p m IN VDDH
  PM1 p OUT IN m
  NM1 n OUT IN VSS`, "IN=0 OUT=1 m=1", "OUT!");

add(LS, "Fig. 12(c) buffer: diode-connected inverter", `
  PM2 p m m VDDH
  PM1 p OUT IN m
  NM1 n OUT IN VSS`, "IN=0 OUT=1:0.75 m=X:0.75", "OUT!");

add(LS, "Fig. 12(d) buffer: split-control inverter", `
  PM1 p OUT INA VDDH
  NM1 n OUT INB VSS`, "INA=0 INB=0 OUT=1", "OUT!");

// Drawn in the paper with a P-type symbol under the label NM1, and OUT taken below it.
add(LS, "Fig. 12(e) buffer: improved split-control", `
  PM2 p m INA VDDH
  PM1 p k IN m
  NM1 p OUT IN k
  NM2 n OUT INB VSS`, "INA=0 IN=0 INB=0 OUT=1 m=1 k=1", "OUT!");

// The paper labels both pull-ups PM1 and the bottom N-type device PM2.
add(LS, "Fig. 12(f) buffer: enabled split-control", `
  PM1 p OUT INA VDDH
  PM1E p OUT EN VDDH
  NM1 n OUT EN k
  NM2 n k INB VSS`, "INA=1 INB=1 EN=1 OUT=0 k=0", "OUT!");

export const samples: Record<string, Ccr> = Object.assign({}, ...Object.values(groups));
