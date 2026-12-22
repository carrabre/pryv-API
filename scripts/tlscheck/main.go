// tlscheck checks a named TLS terminator without sending any application data.
// Run with Go 1.25+ so the negotiated group is available in ConnectionState.
package main

import (
	"crypto/tls"
	"crypto/x509"
	"errors"
	"fmt"
	"net"
	"net/url"
	"os"
	"time"
)

// A nil pool selects the system's trusted roots.
func checkOrigin(origin, mode string, roots *x509.CertPool) error {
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
	type offer struct {
		name     string
		min, max uint16
		groups   []tls.CurveID // nil offers Go's defaults
		want     tls.CurveID   // 0 if a strict endpoint must refuse the offer
	}
	offers := []offer{
		{"default", tls.VersionTLS13, tls.VersionTLS13, nil, tls.X25519MLKEM768},
		{"hybrid", tls.VersionTLS13, tls.VersionTLS13, []tls.CurveID{tls.X25519MLKEM768}, tls.X25519MLKEM768},
	}
	if mode == "require" {
		// Offer every classical group at once: the peer may accept any one of them.
		classical := []tls.CurveID{tls.X25519, tls.CurveP256, tls.CurveP384, tls.CurveP521}
		offers = append(offers,
			offer{"classical", tls.VersionTLS13, tls.VersionTLS13, classical, 0},
			offer{"TLS 1.2 or older", tls.VersionTLS10, tls.VersionTLS12, nil, 0})
	} else {
		offers = append(offers,
			offer{"classical", tls.VersionTLS13, tls.VersionTLS13, []tls.CurveID{tls.X25519}, tls.X25519})
	}
	for _, offer := range offers {
		conn, err := tls.DialWithDialer(dialer, "tcp", address, &tls.Config{
			ServerName: host, RootCAs: roots, MinVersion: offer.min, MaxVersion: offer.max,
			CurvePreferences: offer.groups,
		})
		if err == nil {
			defer conn.Close()
		}
		if offer.want == 0 {
			if err == nil {
				state := conn.ConnectionState()
				return fmt.Errorf("strict endpoint accepted a %s handshake: %s with %v", offer.name,
					tls.VersionName(state.Version), state.CurveID)
			}
			// Connection resets, certificate failures and timeouts are inconclusive.
			var peerError *net.OpError
			if errors.As(err, &peerError) && peerError.Op == "remote error" &&
				(peerError.Err.Error() == "tls: handshake failure" ||
					peerError.Err.Error() == "tls: protocol version not supported") {
				fmt.Printf("%s %s: rejected by peer TLS alert\n", address, offer.name)
				continue
			}
			return fmt.Errorf("%s offer: expected a refusal by TLS alert, got %w", offer.name, err)
		}
		if err != nil {
			return fmt.Errorf("%s: %w", offer.name, err)
		}
		state := conn.ConnectionState()
		if state.DidResume || state.CurveID != offer.want || len(state.VerifiedChains) == 0 {
			return fmt.Errorf("%s: expected fresh authenticated TLS 1.3 with %v, got %v", offer.name, offer.want, state.CurveID)
		}
		// The cipher suite is reported, not judged: Go servers such as Caddy pick AES-128 for a Go
		// client and offer no setting for it.
		fmt.Printf("%s %s: TLS 1.3 %v (0x%04x) %s\n", address, offer.name, state.CurveID, uint16(state.CurveID), tls.CipherSuiteName(state.CipherSuite))
	}
	return nil
}

func main() {
	if len(os.Args) != 3 {
		fmt.Fprintln(os.Stderr, "usage: tlscheck https://hostname[:port] prefer|require")
		os.Exit(2)
	}
	if err := checkOrigin(os.Args[1], os.Args[2], nil); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
