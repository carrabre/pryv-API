// Run with: go test scripts/tlscheck/main.go scripts/tlscheck/main_test.go
package main

import (
	"crypto/tls"
	"crypto/x509"
	"io"
	"log"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
)

func TestCheckOrigin(t *testing.T) {
	hybrid := []tls.CurveID{tls.X25519MLKEM768}
	for _, test := range []struct {
		name, mode string
		groups     []tls.CurveID // for TLS 1.3
		tls12      bool
		want       string // part of the error, or empty if the endpoint passes
	}{
		// Go's TLS stack is Caddy's. These are the settings of deployment/Caddyfile.
		{"hybrid_only", "require", hybrid, false, ""},
		{"hybrid_preferred", "prefer", append(hybrid, tls.X25519, tls.CurveP256, tls.CurveP384), false, ""},
		{"hybrid_preferred is not strict", "require", append(hybrid, tls.X25519), false, "TLS 1.3 with X25519"},
		{"also P-256", "require", append(hybrid, tls.CurveP256), false, "TLS 1.3 with CurveP256"},
		{"also P-521", "require", append(hybrid, tls.CurveP521), false, "TLS 1.3 with CurveP521"},
		{"also TLS 1.2", "require", hybrid, true, "TLS 1.2 with"},
		{"classical only", "require", []tls.CurveID{tls.X25519}, false, "default: expected"},
	} {
		t.Run(test.name, func(t *testing.T) {
			server := httptest.NewUnstartedServer(http.NotFoundHandler())
			server.Config.ErrorLog = log.New(io.Discard, "", 0)
			server.TLS = &tls.Config{MinVersion: tls.VersionTLS13, CurvePreferences: test.groups}
			if test.tls12 {
				server.TLS.GetConfigForClient = func(hello *tls.ClientHelloInfo) (*tls.Config, error) {
					if slices.Contains(hello.SupportedVersions, tls.VersionTLS13) {
						return nil, nil
					}
					return &tls.Config{Certificates: server.TLS.Certificates}, nil
				}
			}
			server.StartTLS()
			defer server.Close()
			roots := x509.NewCertPool()
			roots.AddCert(server.Certificate())
			err := checkOrigin(server.URL, test.mode, roots)
			if test.want == "" && err != nil {
				t.Fatal(err)
			}
			if test.want != "" && (err == nil || !strings.Contains(err.Error(), test.want)) {
				t.Fatalf("expected %q, got %v", test.want, err)
			}
		})
	}
}
