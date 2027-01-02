import XCTest

final class SeptuagintTests: XCTestCase {
    // Only public, bundled Scripture in this fresh simulator. No test bridge,
    // JS evaluation, network source, seeded browser state or test-only URL.
    private let greek = "Brenton Septuagint · Ancient Greek"
    private let english = "Brenton Septuagint · English"
    private let greekFirst = "ἘΝ ἀρχῇ ἐποίησεν ὁ Θεὸς"
    private let englishFirst = "the beginning God made the heaven and the earth."

    private func exact(_ label: String) -> NSPredicate {
        NSPredicate(format: "label == %@ OR identifier == %@", label, label)
    }

    private func prefix(_ label: String) -> NSPredicate {
        NSPredicate(format: "label == %@ OR label BEGINSWITH %@ OR label BEGINSWITH %@", label, label + " ", label + "\n")
    }

    // Offscreen HTML dialog content may not yet be exposed by WebKit.
    // Bounded real scroll gestures, then exactly one hittable control.
    private func retainFailureEvidence(_ web: XCUIElement, label: String) {
        // Fresh simulator, only public bundled Scripture. Explicit bounded
        // hierarchy and screenshot make an AX mismatch reproducible.
        let hierarchy = XCTAttachment(string: String(web.debugDescription.prefix(20_000)))
        hierarchy.name = "Failure accessibility hierarchy"
        hierarchy.lifetime = .keepAlways
        add(hierarchy)
        let screenshot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        screenshot.name = "Failure screen: " + label
        screenshot.lifetime = .keepAlways
        add(screenshot)
    }

    private func reveal(_ query: XCUIElementQuery, in scroller: XCUIElement,
                        label: String, upward: Bool = true, attempts: Int = 10,
                        file: StaticString = #filePath, line: UInt = #line) throws -> XCUIElement {
        for attempt in 0...attempts {
            let candidates = query.allElementsBoundByIndex.filter { $0.exists && $0.isHittable }
            if candidates.count == 1 { return candidates[0] }
            XCTAssertLessThan(candidates.count, 2, "Ambiguous hittable control", file: file, line: line)
            if attempt < attempts {
                if upward { scroller.swipeUp() } else { scroller.swipeDown() }
            }
        }
        retainFailureEvidence(scroller, label: label)
        XCTFail("Expected control was not reachable after bounded scrolling: " + label, file: file, line: line)
        throw SmokeFailure.unreachable
    }

    private enum SmokeFailure: Error { case unreachable }

    private func tap(_ web: XCUIElement, _ label: String, row: Bool = false,
                     toggle: Bool = false, upward: Bool = true, attempts: Int = 10) throws {
        // Observed on the actual iOS 26.3 WebKit accessibility hierarchy:
        // aria-pressed comparison is Switch, not an ordinary Button.
        let query = toggle ? web.switches.matching(exact(label)) :
            web.buttons.matching(row ? prefix(label) : exact(label))
        let button = try reveal(query, in: web, label: label, upward: upward, attempts: attempts)
        XCTAssertTrue(button.isEnabled, label)
        button.tap()
    }

    private func text(_ web: XCUIElement, contains fragment: String,
                      upward: Bool = true, attempts: Int = 10) throws {
        let query = web.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", fragment))
        // The same public verse may occur in the selected chapter and the
        // comparison. Here existence of either real visible rendering suffices.
        for attempt in 0...attempts {
            if query.allElementsBoundByIndex.contains(where: { $0.exists && $0.isHittable }) { return }
            if attempt < attempts {
                if upward { web.swipeUp() } else { web.swipeDown() }
            }
        }
        retainFailureEvidence(web, label: "source text")
        XCTFail("Expected visible source text missing: " + fragment)
        throw SmokeFailure.unreachable
    }

    private func select(_ app: XCUIApplication, web: XCUIElement, control: String,
                        option: String) throws {
        // Actual iOS 26.3 WebKit exposes these named HTML selects as
        // Other elements. Retain the standard popup/button representations
        // for other installed runtimes, and never inject a change.
        var selectedControl = false
        for attempt in 0...10 {
            let predicate = exact(control)
            let matches = (web.otherElements.matching(predicate).allElementsBoundByIndex
                + web.popUpButtons.matching(predicate).allElementsBoundByIndex
                + web.buttons.matching(predicate).allElementsBoundByIndex)
                .filter { $0.exists && $0.isHittable }
            XCTAssertLessThan(matches.count, 2, "Ambiguous native select: " + control)
            if let candidate = matches.first {
                XCTAssertTrue(candidate.isEnabled, control)
                candidate.tap()
                selectedControl = true
                break
            }
            if attempt < 10 { web.swipeDown() }
        }
        if !selectedControl { retainFailureEvidence(web, label: control) }
        XCTAssertTrue(selectedControl, "Native select is not reachable: " + control)
        // Different installed iOS runtimes expose the native option UI as a
        // picker wheel or a menu/list. Both paths choose the same exact option.
        let wheel = app.pickerWheels.firstMatch
        if wheel.waitForExistence(timeout: 2) {
            XCTAssertEqual(app.pickerWheels.count, 1)
            wheel.adjust(toPickerWheelValue: option)
        } else {
            let predicate = exact(option)
            var selected = false
            for attempt in 0...10 {
                for type in [XCUIElement.ElementType.button, .cell, .staticText] {
                    let matches = app.descendants(matching: type).matching(predicate)
                        .allElementsBoundByIndex.filter { $0.exists && $0.isHittable }
                    XCTAssertLessThan(matches.count, 2, "Ambiguous native option: " + option)
                    if let candidate = matches.first {
                        candidate.tap()
                        selected = true
                        break
                    }
                }
                if selected { break }
                if attempt < 10 { app.swipeUp() }
            }
            if !selected { retainFailureEvidence(web, label: control + " option") }
            XCTAssertTrue(selected, "Native select option unavailable: " + option)
        }
        let done = app.buttons.matching(exact("Done"))
        if done.count == 1 && done.firstMatch.isHittable { done.firstMatch.tap() }
    }

    func testSourceNativeBrentonOpensVerifiedBooksAndReturnsToOriginalEdition() throws {
        continueAfterFailure = false
        executionTimeAllowance = 480
        let app = XCUIApplication()
        app.launch()
        defer { app.terminate() }
        let web = app.webViews.firstMatch
        XCTAssertTrue(web.waitForExistence(timeout: 30))
        let original = web.buttons.matching(exact("Psalm 22:2")).firstMatch
        XCTAssertTrue(original.waitForExistence(timeout: 30))
        XCTAssertTrue(web.buttons.matching(exact("DRC")).firstMatch.exists)

        try tap(web, "Bible")
        try tap(web, "Bible editions", row: true)
        try tap(web, greek, row: true)
        // Actual source-loaded chapter cannot appear unless the native
        // resource, bounded gzip decompression and both SHA checks passed.
        let greekVerse = web.buttons.matching(exact("Select GEN.1.1 · " + greek)).firstMatch
        XCTAssertTrue(greekVerse.waitForExistence(timeout: 30))
        try text(web, contains: greekFirst)
        try tap(web, "Compare same native coordinate", toggle: true, upward: false)
        try text(web, contains: "Same coordinate · not verified equivalence")
        try text(web, contains: englishFirst)
        try tap(web, "Close coordinate comparison", toggle: true, upward: false)
        try tap(web, "Back", upward: false)

        try tap(web, english, row: true)
        let englishVerse = web.buttons.matching(exact("Select GEN.1.1 · " + english)).firstMatch
        XCTAssertTrue(englishVerse.waitForExistence(timeout: 30))
        try text(web, contains: englishFirst)
        try select(app, web: web, control: "Septuagint edition", option: greek)
        XCTAssertTrue(greekVerse.waitForExistence(timeout: 30))
        try select(app, web: web, control: "Septuagint book", option: "Proverbs · ΠΑΡΟΙΜΙΑΙ (PRO)")
        let proverb = web.buttons.matching(exact("Select PRO.1.1 · " + greek)).firstMatch
        XCTAssertTrue(proverb.waitForExistence(timeout: 30))
        try select(app, web: web, control: "Septuagint chapter", option: "30 · no verse markers")
        try text(web, contains: "This chapter marker has no numbered source verse markers. No verse text is synthesized.")
        XCTAssertFalse(web.buttons.matching(exact("Select PRO.30.1 · " + greek)).firstMatch.exists)

        try select(app, web: web, control: "Septuagint edition", option: english)
        try select(app, web: web, control: "Septuagint verse", option: "1")
        let noteVerse = web.buttons.matching(exact("Select PRO.30.1 · " + english)).firstMatch
        XCTAssertTrue(noteVerse.waitForExistence(timeout: 30))
        try text(web, contains: "Note-only source marker. No Scripture text at this coordinate.")
        try tap(web, "Compare same native coordinate", toggle: true, upward: false)
        try text(web, contains: "No source verse marker at this coordinate. No text substituted.")
        try tap(web, "Back", upward: false)
        try tap(web, "Back", upward: false)
        try tap(web, "Close", upward: false)
        XCTAssertTrue(original.waitForExistence(timeout: 10))
        XCTAssertTrue(original.isHittable)
        XCTAssertTrue(web.buttons.matching(exact("DRC")).firstMatch.isHittable)
    }
}
