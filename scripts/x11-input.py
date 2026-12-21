#!/usr/bin/env python3
"""Line-driven X11 input helper for the smoke check: real XTest input plus a probe window."""
import ctypes
import sys
import time

X = ctypes.CDLL('libX11.so.6')
XT = ctypes.CDLL('libXtst.so.6')

X.XOpenDisplay.restype = ctypes.c_void_p
X.XOpenDisplay.argtypes = [ctypes.c_char_p]
X.XDefaultScreen.argtypes = [ctypes.c_void_p]
X.XRootWindow.argtypes = [ctypes.c_void_p, ctypes.c_int]
X.XRootWindow.restype = ctypes.c_ulong
X.XCreateSimpleWindow.argtypes = [
    ctypes.c_void_p, ctypes.c_ulong, ctypes.c_int, ctypes.c_int, ctypes.c_uint, ctypes.c_uint,
    ctypes.c_uint, ctypes.c_ulong, ctypes.c_ulong,
]
X.XCreateSimpleWindow.restype = ctypes.c_ulong
X.XMapRaised.argtypes = [ctypes.c_void_p, ctypes.c_ulong]
X.XSelectInput.argtypes = [ctypes.c_void_p, ctypes.c_ulong, ctypes.c_long]
X.XDestroyWindow.argtypes = [ctypes.c_void_p, ctypes.c_ulong]
X.XSync.argtypes = [ctypes.c_void_p, ctypes.c_int]
X.XFlush.argtypes = [ctypes.c_void_p]
X.XStoreName.argtypes = [ctypes.c_void_p, ctypes.c_ulong, ctypes.c_char_p]
X.XChangeWindowAttributes.argtypes = [ctypes.c_void_p, ctypes.c_ulong, ctypes.c_ulong, ctypes.c_void_p]
X.XMoveResizeWindow.argtypes = [
    ctypes.c_void_p, ctypes.c_ulong, ctypes.c_int, ctypes.c_int, ctypes.c_uint, ctypes.c_uint,
]
X.XRaiseWindow.argtypes = [ctypes.c_void_p, ctypes.c_ulong]
X.XTranslateCoordinates.argtypes = [
    ctypes.c_void_p, ctypes.c_ulong, ctypes.c_ulong, ctypes.c_int, ctypes.c_int,
    ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_ulong),
]
X.XTranslateCoordinates.restype = ctypes.c_int
X.XQueryPointer.argtypes = [
    ctypes.c_void_p, ctypes.c_ulong, ctypes.POINTER(ctypes.c_ulong), ctypes.POINTER(ctypes.c_ulong),
    ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_int),
    ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_uint),
]
X.XQueryPointer.restype = ctypes.c_int
X.XCheckTypedWindowEvent.argtypes = [
    ctypes.c_void_p, ctypes.c_ulong, ctypes.c_int, ctypes.c_void_p,
]
X.XCheckTypedWindowEvent.restype = ctypes.c_int
XT.XTestFakeMotionEvent.argtypes = [
    ctypes.c_void_p, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_ulong,
]
XT.XTestFakeButtonEvent.argtypes = [
    ctypes.c_void_p, ctypes.c_uint, ctypes.c_int, ctypes.c_ulong,
]
XT.XTestFakeKeyEvent.argtypes = [ctypes.c_void_p, ctypes.c_uint, ctypes.c_int, ctypes.c_ulong]
X.XStringToKeysym.argtypes = [ctypes.c_char_p]
X.XStringToKeysym.restype = ctypes.c_ulong
X.XKeysymToKeycode.argtypes = [ctypes.c_void_p, ctypes.c_ulong]
X.XKeysymToKeycode.restype = ctypes.c_uint

BUTTON_PRESS = 4
EVENT_SIZE = 256

CW_OVERRIDE_REDIRECT = 1 << 9


class XSetWindowAttributes(ctypes.Structure):
    _fields_ = [
        ('background_pixmap', ctypes.c_ulong),
        ('background_pixel', ctypes.c_ulong),
        ('border_pixmap', ctypes.c_ulong),
        ('border_pixel', ctypes.c_ulong),
        ('bit_gravity', ctypes.c_int),
        ('win_gravity', ctypes.c_int),
        ('backing_store', ctypes.c_int),
        ('backing_planes', ctypes.c_ulong),
        ('backing_pixel', ctypes.c_ulong),
        ('save_under', ctypes.c_int),
        ('event_mask', ctypes.c_long),
        ('do_not_propagate_mask', ctypes.c_long),
        ('override_redirect', ctypes.c_int),
        ('colormap', ctypes.c_ulong),
        ('cursor', ctypes.c_ulong),
    ]


display_name = (sys.argv[1] if len(sys.argv) > 1 else ':0').encode()
display = X.XOpenDisplay(display_name)
if not display:
    print('error could not open display', flush=True)
    sys.exit(1)
root = X.XRootWindow(ctypes.c_void_p(display), X.XDefaultScreen(ctypes.c_void_p(display)))
probe_window = None
normal_window = None


def sync():
    X.XSync(ctypes.c_void_p(display), 0)


def motion(x, y):
    XT.XTestFakeMotionEvent(ctypes.c_void_p(display), -1, int(x), int(y), 0)
    sync()


def button(number, is_pressed):
    XT.XTestFakeButtonEvent(ctypes.c_void_p(display), int(number), 1 if is_pressed else 0, 0)
    sync()


for raw_line in sys.stdin:
    parts = raw_line.split()
    if not parts:
        continue
    command = parts[0]
    try:
        if command == 'move':
            motion(parts[1], parts[2])
        elif command == 'press':
            button(parts[1], True)
        elif command == 'release':
            button(parts[1], False)
        elif command == 'click':
            motion(parts[1], parts[2])
            number = parts[3] if len(parts) > 3 else '1'
            button(number, True)
            button(number, False)
        elif command == 'double-click':
            motion(parts[1], parts[2])
            number = parts[3] if len(parts) > 3 else '1'
            button(number, True)
            button(number, False)
            first_release = time.monotonic()
            button(number, True)
            button(number, False)
            second_release = time.monotonic()
            print('gap ' + format((second_release - first_release) * 1000, '.3f'), flush=True)
            continue
        elif command == 'key':
            keysym = X.XStringToKeysym(parts[1].encode())
            keycode = X.XKeysymToKeycode(ctypes.c_void_p(display), keysym)
            if keycode == 0:
                raise ValueError('unknown key ' + parts[1])
            XT.XTestFakeKeyEvent(ctypes.c_void_p(display), keycode, 1, 0)
            XT.XTestFakeKeyEvent(ctypes.c_void_p(display), keycode, 0, 0)
            sync()
        elif command == 'beneath':
            if probe_window is not None:
                X.XDestroyWindow(ctypes.c_void_p(display), probe_window)
            probe_window = X.XCreateSimpleWindow(
                ctypes.c_void_p(display),
                root,
                int(parts[1]),
                int(parts[2]),
                int(parts[3]),
                int(parts[4]),
                0,
                0,
                0xFFFFFF,
            )
            X.XStoreName(ctypes.c_void_p(display), probe_window, b'desktop-timer-smoke-probe')
            X.XSelectInput(ctypes.c_void_p(display), probe_window, 1 << 2)
            attributes = XSetWindowAttributes()
            attributes.override_redirect = 1
            X.XChangeWindowAttributes(
                ctypes.c_void_p(display),
                probe_window,
                CW_OVERRIDE_REDIRECT,
                ctypes.byref(attributes),
            )
            X.XMapRaised(ctypes.c_void_p(display), probe_window)
            sync()
        elif command == 'hit':
            motion(parts[1], parts[2])
            root_return = ctypes.c_ulong()
            child_return = ctypes.c_ulong()
            root_x = ctypes.c_int()
            root_y = ctypes.c_int()
            win_x = ctypes.c_int()
            win_y = ctypes.c_int()
            mask = ctypes.c_uint()
            X.XQueryPointer(
                ctypes.c_void_p(display),
                root,
                ctypes.byref(root_return),
                ctypes.byref(child_return),
                ctypes.byref(root_x),
                ctypes.byref(root_y),
                ctypes.byref(win_x),
                ctypes.byref(win_y),
                ctypes.byref(mask),
            )
            print('hit ' + hex(child_return.value), flush=True)
            continue
        elif command == 'beneath-presses':
            presses = []
            event = ctypes.create_string_buffer(EVENT_SIZE)
            if probe_window is not None:
                while X.XCheckTypedWindowEvent(
                    ctypes.c_void_p(display), probe_window, BUTTON_PRESS, event
                ):
                    presses.append('1')
            print('presses ' + str(len(presses)), flush=True)
            continue
        elif command == 'normal':
            if normal_window is None:
                normal_window = X.XCreateSimpleWindow(
                    ctypes.c_void_p(display), root, 0, 0, 10, 10, 0, 0, 0xE0E0E0
                )
                X.XStoreName(
                    ctypes.c_void_p(display), normal_window, b'desktop-timer-smoke-normal'
                )
                X.XMapRaised(ctypes.c_void_p(display), normal_window)
                sync()
            X.XMoveResizeWindow(
                ctypes.c_void_p(display),
                normal_window,
                int(parts[1]),
                int(parts[2]),
                int(parts[3]),
                int(parts[4]),
            )
            X.XRaiseWindow(ctypes.c_void_p(display), normal_window)
            sync()
            time.sleep(0.4)
            root_x = ctypes.c_int()
            root_y = ctypes.c_int()
            child = ctypes.c_ulong()
            X.XTranslateCoordinates(
                ctypes.c_void_p(display),
                normal_window,
                root,
                0,
                0,
                ctypes.byref(root_x),
                ctypes.byref(root_y),
                ctypes.byref(child),
            )
            print('normal ' + str(root_x.value) + ' ' + str(root_y.value), flush=True)
            continue
        elif command == 'normal-destroy':
            if normal_window is not None:
                X.XDestroyWindow(ctypes.c_void_p(display), normal_window)
                normal_window = None
                sync()
        elif command == 'beneath-destroy':
            if probe_window is not None:
                X.XDestroyWindow(ctypes.c_void_p(display), probe_window)
                probe_window = None
                sync()
        elif command == 'quit':
            print('ok', flush=True)
            break
        else:
            print('error unknown command ' + command, flush=True)
            continue
        print('ok', flush=True)
    except Exception as error:  # noqa: BLE001
        print('error ' + str(error), flush=True)
