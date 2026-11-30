import { describe, expect, it } from "vitest";
import { positionMatch, topicRisk } from "./risk";

const starting = (...o: any[]) => ({ kind: "starting" as const, outcomes: o });
const fallback = (...o: any[]) => ({ kind: "fallback" as const, outcomes: o });
const notAcc = (...o: any[]) => ({ kind: "not_acceptable" as const, outcomes: o });

describe("topicRisk", () => {
  it("nessun rischio quando la posizione di partenza è tutta soddisfatta", () => {
    expect(topicRisk({ positions: [starting("met", "met"), notAcc("not_detected")] })).toBe("none");
  });
  it("rischio alto se una regola non accettabile è rilevata, anche con la partenza soddisfatta", () => {
    expect(topicRisk({ positions: [starting("met"), notAcc("detected", "not_detected")] })).toBe("high");
  });
  it("rischio medio quando regge solo il fallback", () => {
    expect(topicRisk({ positions: [starting("not_met"), fallback("met"), notAcc("not_detected")] })).toBe("medium");
  });
  it("rischio alto quando né partenza né fallback reggono", () => {
    expect(topicRisk({ positions: [starting("not_met"), fallback("not_met"), notAcc("not_detected")] })).toBe("high");
  });
  it("non trovato quando i documenti non parlano del tema", () => {
    expect(topicRisk({ positions: [starting("not_verifiable"), notAcc("not_verifiable")], nothingFound: true })).toBe("not_found");
  });
  it("non verificabile quando nessuna regola è giudicabile", () => {
    expect(topicRisk({ positions: [starting("not_verifiable"), notAcc("not_verifiable")] })).toBe("not_verifiable");
  });
  it("in corso finché c'è una regola in attesa", () => {
    expect(topicRisk({ positions: [starting("met", "pending")] })).toBe("pending");
  });
  it("una partenza con regole non verificate e nessuna smentita è 'non verificabile', non 'nessun rischio' né 'alto'", () => {
    expect(topicRisk({ positions: [starting("met", "not_verifiable"), notAcc("not_detected")] })).toBe("not_verifiable");
  });
  it("lo stesso vale per un ripiego, se la partenza non regge", () => {
    expect(topicRisk({ positions: [starting("not_met"), fallback("not_verifiable", "met"), notAcc("not_detected")] })).toBe("not_verifiable");
  });
  it("resta alto se le posizioni sono smentite, anche con altre regole non verificate", () => {
    expect(topicRisk({ positions: [starting("not_met", "not_verifiable"), fallback("not_met"), notAcc("not_detected")] })).toBe("high");
  });
  it("una clausola non accettabile rilevata resta alto anche con regole non verificate", () => {
    expect(topicRisk({ positions: [starting("met", "not_verifiable"), notAcc("detected")] })).toBe("high");
  });
});

describe("positionMatch", () => {
  it("conta in modo letterale anche sulla posizione non accettabile", () => {
    expect(positionMatch(["detected", "detected"])).toEqual({ positive: 2, judged: 2, notVerifiable: 0 });
    expect(positionMatch(["not_detected", "not_detected"])).toEqual({ positive: 0, judged: 2, notVerifiable: 0 });
  });
  it("separa le non verificabili", () => {
    expect(positionMatch(["met", "met", "not_met", "not_verifiable"])).toEqual({ positive: 2, judged: 3, notVerifiable: 1 });
  });
});
