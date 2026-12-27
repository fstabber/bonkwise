import QtQuick
import Quickshell
import Quickshell.Io
import Quickshell.Wayland

// Badges beside Megabonk's upgrade cards. Click-through, never takes the keyboard, and hidden unless an offer screen is open.
ShellRoot {
    id: root
    property var d: ({ show: false })

    FontLoader { id: pixel; source: Qt.resolvedUrl("alagard.ttf") }

    Process {
        id: watcher
        command: ["node", Qt.resolvedUrl("daemon.js").toString().replace("file://", "")]
        running: true
        stdout: SplitParser {
            onRead: line => { try { root.d = JSON.parse(line) } catch (e) { root.d = { show: false } } }
        }
        stderr: SplitParser { onRead: line => console.warn(line) }
        onExited: { root.d = { show: false }; again.start() }
    }
    Timer { id: again; interval: 3000; onTriggered: watcher.running = true }

    PanelWindow {
        id: win
        readonly property var target: Quickshell.screens.find(s => s.name === root.d.output) ?? null
        readonly property real k: target && root.d.w ? target.width / root.d.w : 1       // screenshot pixels to window units
        readonly property real u: target ? target.width / 2560 : 1                       // sizes below are for a 2560 px wide screen

        visible: root.d.show === true && target !== null
        screen: target ?? Quickshell.screens[0]
        anchors { left: true; top: true }
        margins.left: (root.d.x ?? 0) * k
        implicitWidth: Math.max(1, ((root.d.x2 ?? 0) - (root.d.x ?? 0)) * k)
        implicitHeight: target ? target.height : 1
        exclusionMode: ExclusionMode.Ignore
        color: "transparent"
        mask: Region {}
        WlrLayershell.layer: WlrLayer.Overlay
        WlrLayershell.namespace: "megabonk-overlay"
        WlrLayershell.keyboardFocus: WlrKeyboardFocus.None

        Rectangle {
            visible: !!root.d.head
            y: (root.d.headY ?? 0) * win.k - height / 2
            width: parent.width; height: 56 * win.u
            color: "#f0141b19"; border.color: "#ffd447"; border.width: 3 * win.u
            Text {
                anchors { fill: parent; margins: 10 * win.u }
                text: root.d.head ?? ""; color: "#ffd447"
                font.family: pixel.name; font.pixelSize: 32 * win.u; fontSizeMode: Text.HorizontalFit; minimumPixelSize: 12
                horizontalAlignment: Text.AlignHCenter; verticalAlignment: Text.AlignVCenter
            }
        }

        Repeater {
            model: root.d.cards ?? []
            Item {
                id: badge
                required property var modelData
                readonly property color tint: ({ good: "#5ce685", mid: "#ffb84d", bad: "#ff8175" })[modelData.c] ?? "#a9b3ae"
                width: win.width; height: body.implicitHeight + 28 * win.u
                y: modelData.y * win.k - height / 2

                Rectangle { // pointer towards the card
                    width: 18 * win.u; height: width; rotation: 45; antialiasing: true
                    x: 3 * win.u; anchors.verticalCenter: parent.verticalCenter; color: badge.tint
                }
                Rectangle {
                    anchors { fill: parent; leftMargin: 11 * win.u }
                    color: badge.modelData.best ? "#1d5a38" : "#f0141b19"
                    border.color: badge.tint; border.width: (badge.modelData.best ? 5 : 3) * win.u
                    Column {
                        id: body
                        anchors { left: parent.left; right: parent.right; verticalCenter: parent.verticalCenter; margins: 14 * win.u }
                        spacing: 3 * win.u
                        Text {
                            width: parent.width; text: badge.modelData.t; color: badge.tint
                            font.family: pixel.name; font.pixelSize: (badge.modelData.best ? 48 : 34) * win.u
                            fontSizeMode: Text.HorizontalFit; minimumPixelSize: 12
                        }
                        Text {
                            width: parent.width; text: badge.modelData.s; color: "#ffffff"; wrapMode: Text.WordWrap
                            font.family: "Inter"; font.weight: Font.DemiBold; font.pixelSize: 19 * win.u
                        }
                        Text {
                            visible: text !== ""; width: parent.width; text: badge.modelData.n; color: "#c9d3ce"; wrapMode: Text.WordWrap
                            font.family: "Inter"; font.pixelSize: 16 * win.u
                        }
                    }
                }
            }
        }
    }
}
