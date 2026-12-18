// tlscheck checks a named TLS terminator without sending any application data.
// Run with Go 1.25+ so the negotiated group is available in ConnectionState.
package main

import (
	"crypto/tls"
	"errors"
	"fmt"
	"net"
	"net/url"
	"os"
	"time"
)

func isQuantumSafeCipher(suite uint16) bool {
	return suite == tls.TLS_AES_256_GCM_SHA384 || suite == tls.TLS_CHACHA20_POLY1305_SHA256
}

func checkOrigin(origin, mode string) error {
	u, err := url.Parse(origin)
	if err != nil || u.Scheme != "https" || u.Hostname() == "" || u.User != nil ||
		(u.Path != "" && u.Path != "/") || u.RawQuery != "" || u.Fragment != "" {
		return errors.New("supply an HTTPS origin without credentials, path, query or fragment")
	}
	if mode != "prefer" && mode != "require" {
		return errors.New("expected prefer or require")
	}
	port := u.Port()
	if port == "" {
		port = "443"
	}
	host := u.Hostname()
	address := net.JoinHostPort(host, port)
	dialer := &net.Dialer{Timeout: 8 * time.Second}
	for _, offer := range []struct {
		name   string
		groups []tls.CurveID
		want   tls.CurveID
	}{
		{"default", nil, tls.X25519MLKEM768},
		{"hybrid", []tls.CurveID{tls.X25519MLKEM768}, tls.X25519MLKEM768},
		{"classical", []tls.CurveID{tls.X25519}, tls.X25519},
	} {
		conn, err := tls.DialWithDialer(dialer, "tcp", address, &tls.Config{
			ServerName: host, MinVersion: tls.VersionTLS13, MaxVersion: tls.VersionTLS13,
			CurvePreferences: offer.groups,
		})
		if err == nil {
			defer conn.Close()
		}
		if mode == "require" && offer.name == "classical" {
			// Connection resets, certificate failures and timeouts are inconclusive.
			var peerError *net.OpError
			if errors.As(err, &peerError) && peerError.Op == "remote error" &&
				peerError.Err.Error() == "tls: handshake failure" {
				fmt.Printf("%s %s: rejected by peer TLS alert\n", address, offer.name)
				continue
			}
			if err == nil {
				return errors.New("strict endpoint accepted a classical handshake")
			}
			return fmt.Errorf("classical offer: expected handshake_failure alert, got %w", err)
		}
		if err != nil {
			return fmt.Errorf("%s: %w", offer.name, err)
		}
		state := conn.ConnectionState()
		if state.DidResume || state.CurveID != offer.want || len(state.VerifiedChains) == 0 {
			return fmt.Errorf("%s: expected fresh authenticated TLS 1.3 with %v, got %v", offer.name, offer.want, state.CurveID)
		}
		if mode == "require" && !isQuantumSafeCipher(state.CipherSuite) {
			return fmt.Errorf("%s: expected 256-bit TLS 1.3 cipher suite, got %s", offer.name, tls.CipherSuiteName(state.CipherSuite))
		}
		fmt.Printf("%s %s: TLS 1.3 %v (0x%04x) %s\n", address, offer.name, state.CurveID, uint16(state.CurveID), tls.CipherSuiteName(state.CipherSuite))
	}
	return nil
}

func main() {
	if len(os.Args) != 3 {
		fmt.Fprintln(os.Stderr, "usage: tlscheck https://hostname[:port] prefer|require")
		os.Exit(2)
	}
	if err := checkOrigin(os.Args[1], os.Args[2]); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
